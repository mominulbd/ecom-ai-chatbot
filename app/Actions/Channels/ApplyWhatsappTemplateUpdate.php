<?php

declare(strict_types=1);

namespace App\Actions\Channels;

use App\Actions\Inbox\Realtime;
use App\Enums\WaTemplateCategory;
use App\Enums\WaTemplateStatus;
use App\Events\Channels\WhatsappTemplateUpdated;
use App\Models\Channel;
use App\Models\WhatsappTemplate;
use App\Services\Channels\Data\InboundTemplateData;
use App\Services\Meta\WhatsappTemplates;

/**
 * message_template_status_update / _quality_update / template_category_update webhooks. Matches by Meta id
 * (or WABA + name + language). Stale events (older than the stored status change) are skipped.
 */
final class ApplyWhatsappTemplateUpdate
{
    public function handle(Channel $channel, InboundTemplateData $d): ?WhatsappTemplate
    {
        $t = WhatsappTemplate::query()->where('channel_id', $channel->id)->where('meta_template_id', $d->metaTemplateId)->first();
        if ($t === null && $d->name !== null && $d->language !== null) {
            $t = WhatsappTemplate::query()->where('channel_id', $channel->id)->where('name', $d->name)->where('language', $d->language)->first();
        }
        if ($t === null) {
            return null;
        }

        $patch = ['meta_template_id' => $t->meta_template_id ?? $d->metaTemplateId];
        if ($d->update === 'status' && $d->status !== null) {
            if ($t->status_updated_at !== null && $t->status_updated_at->gt($d->occurredAt)) {
                return $t; // stale
            }
            $status = WaTemplateStatus::from($d->status);
            $patch += [
                'status' => $status,
                'rejected_reason' => in_array($status->value, WhatsappTemplates::REASON_STATUSES, true) ? $d->reason : null,
                'status_updated_at' => $d->occurredAt,
            ];
        } elseif ($d->update === 'quality' && $d->qualityRating !== null) {
            $patch['quality_rating'] = WhatsappTemplates::normalizeQuality($d->qualityRating);
        } elseif ($d->update === 'category' && $d->category !== null) {
            $patch['category'] = WaTemplateCategory::from($d->category);
        }

        $t->forceFill($patch)->save();
        Realtime::dispatch(new WhatsappTemplateUpdated($t));

        return $t;
    }
}
