<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Channels;

use App\Actions\Channels\SendWhatsappTemplate;
use App\Actions\Channels\WhatsappTemplateActions;
use App\Enums\ChannelType;
use App\Http\Controllers\Controller;
use App\Http\Requests\Channels\ChannelRequest;
use App\Http\Requests\Channels\ListWhatsappTemplatesRequest;
use App\Http\Requests\Channels\SendWhatsappTemplateRequest;
use App\Http\Requests\Channels\StoreWhatsappTemplateRequest;
use App\Http\Resources\Channels\ChannelResource;
use App\Http\Resources\Channels\WhatsappTemplateResource;
use App\Models\Channel;
use App\Models\Conversation;
use App\Models\WhatsappTemplate;
use App\Services\Meta\WhatsappTemplates;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Collection;
use Inertia\Inertia;
use Inertia\Response;

/**
 * WhatsApp message templates (legacy channels/whatsapp/templates): list + sync, create with live preview, delete.
 */
class WhatsappTemplateController extends Controller
{
    /**
     * @param  array<string, mixed>  $filters
     * @return Builder<WhatsappTemplate>
     */
    public static function query(array $filters): Builder
    {
        return WhatsappTemplate::query()->with('creator')
            ->when($filters['channel_id'] ?? null, fn ($q, $v) => $q->where('channel_id', $v))
            ->when($filters['status'] ?? null, fn ($q, $v) => $q->where('status', $v))
            ->when($filters['search'] ?? null, fn ($q, $v) => $q->where('name', 'ilike', '%'.str_replace(['%', '_'], ['\%', '\_'], $v).'%'))
            ->orderByDesc('created_at')->orderByDesc('id');
    }

    public function index(ListWhatsappTemplatesRequest $r): Response
    {
        $filters = $r->safe()->except(['cursor', 'per_page']);

        return Inertia::render('channels/whatsapp/templates/index', [
            'filters' => (object) $filters,
            'templates' => WhatsappTemplateResource::collection(self::query($filters)->cursorPaginate((int) ($r->validated('per_page') ?? 30))->withQueryString()),
            'channels' => ChannelResource::collection(self::whatsappChannels())->resolve($r),
            'can_manage' => $r->user()->can('manage-workspace'),
        ]);
    }

    public function create(ChannelRequest $r): Response
    {
        return Inertia::render('channels/whatsapp/templates/create', [
            'channels' => ChannelResource::collection(self::whatsappChannels())->resolve($r),
            'languages' => WhatsappTemplates::LANGUAGES,
            'limits' => WhatsappTemplates::LIMITS,
            'header_media_max' => WhatsappTemplates::HEADER_MEDIA_MAX,
        ]);
    }

    public function store(StoreWhatsappTemplateRequest $r, WhatsappTemplateActions $actions): RedirectResponse
    {
        $actions->create($r->user(), $r->payload(), $r->file('header_sample'));

        return to_route('channels.templates.index')->with('toast', __('channels.templates.toast.created'));
    }

    public function sync(ChannelRequest $r, WhatsappTemplateActions $actions): RedirectResponse
    {
        $result = $actions->sync($r->input('channel_id'));

        return back()->with('toast', __('channels.templates.toast.synced', ['count' => $result['synced']]));
    }

    public function destroy(ChannelRequest $r, WhatsappTemplate $template, WhatsappTemplateActions $actions): RedirectResponse
    {
        $actions->delete($template);

        return back()->with('toast', __('channels.templates.toast.deleted'));
    }

    /** Inbox "Send template" (JSON: the queued message id). */
    public function send(SendWhatsappTemplateRequest $r, Conversation $conversation, SendWhatsappTemplate $send): JsonResponse|RedirectResponse
    {
        $template = WhatsappTemplate::query()->whereKey($r->validated('template_id'))->firstOrFail();
        $m = $send->handle($conversation, $r->user(), $template, (array) $r->validated('parameters', []), $r->validated('client_message_id'));

        return $r->wantsJson() && ! $r->header('X-Inertia')
            ? response()->json(['id' => (string) $m->id, 'delivery_status' => $m->delivery_status->value])
            : back()->with('toast', __('channels.templates.toast.sent'));
    }

    /**
     * @return Collection<int, Channel>
     */
    public static function whatsappChannels(): Collection
    {
        return Channel::query()->where('type', ChannelType::Whatsapp->value)->whereNull('disconnected_at')->orderBy('connected_at')->get();
    }
}
