<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Channels;

use App\Actions\Channels\SendWhatsappTemplate;
use App\Actions\Channels\WhatsappTemplateActions;
use App\Http\Controllers\Controller;
use App\Http\Controllers\Web\Channels\WhatsappTemplateController as WebController;
use App\Http\Requests\Channels\ChannelRequest;
use App\Http\Requests\Channels\ListWhatsappTemplatesRequest;
use App\Http\Requests\Channels\SendWhatsappTemplateRequest;
use App\Http\Requests\Channels\StoreWhatsappTemplateRequest;
use App\Http\Resources\Channels\WhatsappTemplateResource;
use App\Http\Resources\Inbox\MessageResource;
use App\Models\Conversation;
use App\Models\WhatsappTemplate;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;

/**
 * WhatsApp message templates. Realtime: `whatsapp_template.updated` on `private-workspace.{workspaceId}`.
 *
 * @tags Channels
 */
class WhatsappTemplateController extends Controller
{
    /**
     * List templates.
     *
     * Filters: `channel_id`, `status` (APPROVED, PENDING, REJECTED, ...), `search` (name). Cursor paginated.
     */
    public function index(ListWhatsappTemplatesRequest $r): AnonymousResourceCollection
    {
        return WhatsappTemplateResource::collection(
            WebController::query($r->safe()->except(['cursor', 'per_page']))->cursorPaginate(min((int) ($r->validated('per_page') ?? 30), 100))
        );
    }

    /**
     * Show a template.
     */
    public function show(ListWhatsappTemplatesRequest $r, WhatsappTemplate $template): WhatsappTemplateResource
    {
        return WhatsappTemplateResource::make($template->load('creator'));
    }

    /**
     * Create a template.
     *
     * Submitted to Meta for review (status PENDING). Media headers need `header_sample` (multipart; send
     * `components` as JSON then). Meta review rules are reported per field (422).
     */
    public function store(StoreWhatsappTemplateRequest $r, WhatsappTemplateActions $actions): WhatsappTemplateResource
    {
        return WhatsappTemplateResource::make($actions->create($r->user(), $r->payload(), $r->file('header_sample')));
    }

    /**
     * Sync templates from Meta.
     *
     * @return array{data: array{synced: int, removed: int}}
     */
    public function sync(ChannelRequest $r, WhatsappTemplateActions $actions): array
    {
        return ['data' => $actions->sync($r->input('channel_id'))];
    }

    /**
     * Delete a template.
     *
     * Deletes it on Meta (that language version) and locally.
     */
    public function destroy(ChannelRequest $r, WhatsappTemplate $template, WhatsappTemplateActions $actions): Response
    {
        $actions->delete($template);

        return response()->noContent();
    }

    /**
     * Send a template into a conversation.
     *
     * WhatsApp only; allowed outside the 24 h window. Returns the queued message.
     */
    public function send(SendWhatsappTemplateRequest $r, Conversation $conversation, SendWhatsappTemplate $send): MessageResource
    {
        $template = WhatsappTemplate::query()->whereKey($r->validated('template_id'))->firstOrFail();

        return MessageResource::make($send->handle($conversation, $r->user(), $template, (array) $r->validated('parameters', []), $r->validated('client_message_id')));
    }
}
