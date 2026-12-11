<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Inbox;

use App\Actions\Inbox\ConversationContext;
use App\Actions\Inbox\ConversationQuery;
use App\Actions\Inbox\InboxCounts;
use App\Actions\Inbox\MarkConversationRead;
use App\Http\Controllers\Controller;
use App\Http\Requests\Inbox\ListConversationsRequest;
use App\Http\Resources\Inbox\ConversationResource;
use App\Models\Conversation;
use App\Support\Tenancy\CurrentWorkspace;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Unified inbox (Figma 04 Inbox 33:2822, 18 Mobile Inbox 33:17378 / 33:42459).
 */
class InboxController extends Controller
{
    public function index(
        ListConversationsRequest $request,
        ConversationQuery $query,
        InboxCounts $counts,
        ConversationContext $ctx,
        MarkConversationRead $markRead,
        ?Conversation $conversation = null,
    ): Response {
        $user = $request->user();
        $filters = $request->safe()->except(['cursor', 'per_page', 'c']);
        $list = $query->handle($user, $filters)->cursorPaginate(min((int) $request->query('per_page', 30), 100))->withQueryString();

        if ($conversation) {
            $conversation = $markRead->handle($conversation);
        }

        return Inertia::render('inbox/index', [
            'filters' => (object) $filters,
            'conversations' => ConversationResource::collection($list),
            'counts' => fn () => $counts->handle($user),
            'tags' => fn () => $ctx->tags($request),
            'members' => fn () => $ctx->members($request),
            'channels' => fn () => $ctx->channels(),
            'selected' => $conversation ? fn () => [
                'conversation' => $ctx->conversation($conversation, $request),
                'messages' => $ctx->messages($conversation, $request),
                'notes' => $ctx->notes($conversation, $request),
                ...$ctx->contact($conversation->contact_id, $request),
                'templates' => $ctx->templates($conversation),
            ] : null,
            'can' => [
                'assign_others' => CurrentWorkspace::role()?->canManageWorkspace() === true,
                'manage_tags' => CurrentWorkspace::role()?->canManageWorkspace() === true,
            ],
        ]);
    }
}
