<?php

declare(strict_types=1);

namespace App\Actions\Channels;

use App\Actions\Inbox\Realtime;
use App\Enums\ChannelStatus;
use App\Enums\ChannelType;
use App\Enums\MediaKind;
use App\Enums\MediaStatus;
use App\Enums\WaTemplateCategory;
use App\Enums\WaTemplateStatus;
use App\Events\Channels\WhatsappTemplateUpdated;
use App\Exceptions\DomainException;
use App\Models\Channel;
use App\Models\MediaAsset;
use App\Models\User;
use App\Models\WhatsappTemplate;
use App\Services\Channels\MediaStore;
use App\Services\Meta\Adapters\WhatsappAdapter;
use App\Services\Meta\Data\ChannelCredentials;
use App\Services\Meta\Exceptions\MetaApiException;
use App\Services\Meta\MetaChannels;
use App\Services\Meta\WhatsappTemplates;
use App\Support\Audit;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * WhatsApp message templates (legacy modules/whatsapp-templates): create (validated against Meta's review rules,
 * media header sample through the Resumable Upload API), sync from Meta, delete. Review status and quality then
 * arrive by webhook (ApplyWhatsappTemplateUpdate).
 */
final class WhatsappTemplateActions
{
    public function __construct(private readonly MetaChannels $meta) {}

    /**
     * @param  array{channel_id: string, name: string, language: string, category: string, allow_category_change?: bool|null, components: array<string, mixed>}  $data
     */
    public function create(User $actor, array $data, ?UploadedFile $headerSample = null): WhatsappTemplate
    {
        $channel = $this->whatsappChannel($data['channel_id']);
        $components = WhatsappTemplates::normalize($data['components']);

        $asset = null;
        if ($headerSample !== null && ($components['header']['format'] ?? 'TEXT') !== 'TEXT') {
            $asset = $this->storeSample($actor, $headerSample, (string) $components['header']['format']);
            $components['header']['example_media_id'] = (string) $asset->id;
        }

        $issues = WhatsappTemplates::validate($components, $data['category']);
        if ($issues !== []) {
            throw DomainException::make('VALIDATION_FAILED', __('channels.templates.errors.invalid'), 422, array_map(
                static fn (string $code) => [__('channels.templates.rules.'.$code)],
                $issues,
            ));
        }
        if (WhatsappTemplate::query()->where('channel_id', $channel->id)->where('name', $data['name'])->where('language', $data['language'])->exists()) {
            throw DomainException::make('TEMPLATE_EXISTS', __('channels.templates.errors.exists'), 409, ['name' => [__('channels.templates.errors.exists')]]);
        }

        $cred = ChannelCredentials::fromChannel($channel);
        $adapter = $this->adapter();
        try {
            $handle = null;
            if ($asset !== null) {
                $handle = $adapter->uploadTemplateSample($cred, (string) Storage::disk($asset->disk)->get($asset->storage_key), $asset->mime_type, (string) $asset->file_name);
                $components['header']['example_url'] = $handle;
            }
            $created = $adapter->createTemplate($cred, $data['name'], $data['language'], $data['category'], (bool) ($data['allow_category_change'] ?? true), $components, $handle);
        } catch (MetaApiException $e) {
            throw DomainException::make($e->errorCode() === 'CHANNEL_NEEDS_REAUTH' ? 'CHANNEL_NEEDS_REAUTH' : 'META_ERROR', __('channels.templates.errors.meta', ['message' => Str::limit($e->getMessage(), 200)]), 422);
        }

        $t = WhatsappTemplate::query()->create([
            'channel_id' => $channel->id,
            'waba_id' => (string) $channel->external_parent_id,
            'meta_template_id' => $created['id'],
            'name' => $data['name'],
            'language' => $data['language'],
            'category' => WaTemplateCategory::tryFrom((string) $created['category']) ?? WaTemplateCategory::from($data['category']),
            'status' => WaTemplateStatus::tryFrom(strtoupper((string) $created['status'])) ?? WaTemplateStatus::Pending,
            'quality_rating' => 'UNKNOWN',
            'components' => $components,
            'created_by' => $actor->id,
            'status_updated_at' => now(),
            'last_synced_at' => now(),
        ]);
        Audit::record('whatsapp_template.created', $t, ['name' => $t->name, 'language' => $t->language]);

        return $t;
    }

    /**
     * Pulls every template of the WABA(s); rows deleted on Meta are removed locally.
     *
     * @return array{synced: int, removed: int}
     */
    public function sync(?string $channelId = null): array
    {
        $channels = $channelId !== null
            ? [$this->whatsappChannel($channelId)]
            : Channel::query()->where('type', ChannelType::Whatsapp->value)->whereNull('disconnected_at')->where('status', ChannelStatus::Active->value)->get()->all();

        $synced = 0;
        $removed = 0;
        foreach ($channels as $channel) {
            try {
                $rows = $this->adapter()->listTemplates(ChannelCredentials::fromChannel($channel));
            } catch (MetaApiException $e) {
                if ($channelId !== null) {
                    throw DomainException::make('META_ERROR', __('channels.templates.errors.meta', ['message' => Str::limit($e->getMessage(), 200)]), 422);
                }

                continue;
            }
            $seen = [];
            foreach ($rows as $row) {
                $t = WhatsappTemplate::query()->where('channel_id', $channel->id)->where('name', $row['name'])->where('language', $row['language'])->first()
                    ?? new WhatsappTemplate(['channel_id' => $channel->id, 'name' => $row['name'], 'language' => $row['language']]);
                $localComponents = (array) ($t->components ?? []);
                $components = $row['components'];
                // Keep our stored header sample (Meta returns an expiring handle URL).
                if (($localComponents['header']['example_media_id'] ?? null) && ($components['header']['format'] ?? null) === ($localComponents['header']['format'] ?? null)) {
                    $components['header']['example_media_id'] = $localComponents['header']['example_media_id'];
                }
                $statusChanged = ! $t->exists || $t->status->value !== $row['status'];
                $t->forceFill([
                    'waba_id' => (string) $channel->external_parent_id,
                    'meta_template_id' => $row['meta_template_id'],
                    'category' => WaTemplateCategory::from($row['category']),
                    'status' => WaTemplateStatus::from($row['status']),
                    'rejected_reason' => in_array($row['status'], WhatsappTemplates::REASON_STATUSES, true) ? $row['rejected_reason'] : null,
                    'quality_rating' => $row['quality_rating'],
                    'components' => $components,
                    'last_synced_at' => now(),
                    ...($statusChanged ? ['status_updated_at' => now()] : []),
                ])->save();
                if ($statusChanged) {
                    Realtime::dispatch(new WhatsappTemplateUpdated($t));
                }
                $seen[] = $t->id;
                $synced++;
            }
            $removed += WhatsappTemplate::query()->where('channel_id', $channel->id)->whereNotIn('id', $seen)->whereNotNull('meta_template_id')->delete();
        }

        return ['synced' => $synced, 'removed' => $removed];
    }

    public function delete(WhatsappTemplate $template): void
    {
        $channel = Channel::query()->find($template->channel_id);
        if ($channel !== null && $channel->disconnected_at === null) {
            try {
                $this->adapter()->deleteTemplate(ChannelCredentials::fromChannel($channel), $template->name, $template->meta_template_id);
            } catch (MetaApiException $e) {
                $gone = $e->httpStatus === 404 || str_contains(strtolower($e->getMessage()), 'not found') || str_contains(strtolower($e->getMessage()), 'does not exist');
                if (! $gone) {
                    throw DomainException::make('META_ERROR', __('channels.templates.errors.meta', ['message' => Str::limit($e->getMessage(), 200)]), 422);
                }
            }
        }
        Audit::record('whatsapp_template.deleted', $template, ['name' => $template->name, 'language' => $template->language]);
        $template->delete();
    }

    private function whatsappChannel(string $id): Channel
    {
        $channel = Channel::query()->whereKey($id)->whereNull('disconnected_at')->first();
        if ($channel === null || $channel->type !== ChannelType::Whatsapp) {
            throw DomainException::make('NOT_WHATSAPP', __('channels.templates.errors.not_whatsapp'), 422, ['channel_id' => [__('channels.templates.errors.not_whatsapp')]]);
        }
        if ($channel->status === ChannelStatus::NeedsReauth) {
            throw DomainException::make('CHANNEL_NEEDS_REAUTH', __('channels.errors.needs_reauth'), 409);
        }
        if (! $channel->external_parent_id) {
            throw DomainException::make('MISSING_WABA', __('channels.templates.errors.missing_waba'), 422);
        }

        return $channel;
    }

    private function storeSample(User $actor, UploadedFile $file, string $format): MediaAsset
    {
        $mime = (string) $file->getMimeType();
        $kind = match ($format) {
            'IMAGE' => MediaKind::Image,
            'VIDEO' => MediaKind::Video,
            default => MediaKind::File,
        };
        $okMime = match ($format) {
            'IMAGE' => in_array($mime, ['image/jpeg', 'image/png'], true),
            'VIDEO' => $mime === 'video/mp4',
            default => $mime === 'application/pdf',
        };
        if (! $okMime) {
            throw DomainException::make('VALIDATION_FAILED', __('channels.templates.errors.sample_format'), 422, ['header_sample' => [__('channels.templates.errors.sample_format')]]);
        }
        if ($file->getSize() > (WhatsappTemplates::HEADER_MEDIA_MAX[$format] ?? 0)) {
            throw DomainException::make('VALIDATION_FAILED', __('channels.templates.errors.sample_size'), 422, ['header_sample' => [__('channels.templates.errors.sample_size')]]);
        }
        $disk = MediaStore::disk();
        $key = (string) $file->store('wa-templates/'.Str::uuid7()->toString(), $disk);

        return MediaAsset::query()->create([
            'kind' => $kind,
            'purpose' => 'template_sample',
            'disk' => $disk,
            'bucket' => MediaStore::bucket($disk),
            'storage_key' => $key,
            'file_name' => $file->getClientOriginalName(),
            'mime_type' => $mime,
            'size_bytes' => (int) $file->getSize(),
            'status' => MediaStatus::Ready,
            'created_by' => $actor->id,
        ]);
    }

    private function adapter(): WhatsappAdapter
    {
        return $this->meta->whatsapp();
    }
}
