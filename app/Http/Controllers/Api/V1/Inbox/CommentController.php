<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Inbox;

use App\Actions\Inbox\CommentActions;
use App\Actions\Inbox\CommentQuery;
use App\Http\Controllers\Controller;
use App\Http\Requests\Inbox\CommentActionRequest;
use App\Http\Requests\Inbox\InboxRequest;
use App\Http\Requests\Inbox\ListCommentsRequest;
use App\Http\Resources\Inbox\CommentPostResource;
use App\Http\Resources\Inbox\CommentResource;
use App\Models\Comment;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/**
 * Facebook Page / Instagram comments. Realtime: `comment.updated` on `private-workspace.{workspaceId}`.
 *
 * @tags Comments
 */
class CommentController extends Controller
{
    /**
     * List comments.
     *
     * `status`: all | unreplied | replied | ai_replied | hidden | failed; `post` = post external id.
     */
    public function index(ListCommentsRequest $r, CommentQuery $query): AnonymousResourceCollection
    {
        return CommentResource::collection($query->comments($r->safe()->except(['cursor', 'per_page']))
            ->cursorPaginate(min((int) $r->query('per_page', 30), 100)));
    }

    /**
     * Posts with comments.
     *
     * One row per post (newest activity first) with total / unreplied / hidden counts.
     */
    public function posts(ListCommentsRequest $r, CommentQuery $query): AnonymousResourceCollection
    {
        return CommentPostResource::collection($query->posts($r->safe()->except(['cursor', 'per_page'])));
    }

    /**
     * Comment stats.
     *
     * @return array{data: array<string, int>}
     */
    public function stats(InboxRequest $r, CommentQuery $query): array
    {
        return ['data' => $query->stats()];
    }

    /**
     * Show a comment.
     */
    public function show(InboxRequest $r, Comment $comment): CommentResource
    {
        return CommentResource::make($comment->load('channel'));
    }

    /**
     * Reply to a comment.
     *
     * Public reply under the post, or with `private=true` a private reply (DM opener): Meta allows one per
     * comment within 7 days (409 `CONFLICT` / `CHANNEL_WINDOW_CLOSED` otherwise).
     */
    public function reply(CommentActionRequest $r, Comment $comment, CommentActions $actions): CommentResource
    {
        return CommentResource::make($actions->reply($comment, $r->validated('text'), $r->boolean('private')));
    }

    /**
     * Hide or unhide a comment.
     */
    public function hide(CommentActionRequest $r, Comment $comment, CommentActions $actions): CommentResource
    {
        return CommentResource::make($actions->setHidden($comment, $r->boolean('hidden')));
    }

    /**
     * AI suggested reply for a comment (draft, nothing is sent).
     *
     * @return array{data: array{text: string}}
     */
    public function suggest(CommentActionRequest $r, Comment $comment, CommentActions $actions): array
    {
        return ['data' => ['text' => $actions->suggest($comment)]];
    }
}
