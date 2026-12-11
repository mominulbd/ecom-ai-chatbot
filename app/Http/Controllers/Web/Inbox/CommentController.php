<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Inbox;

use App\Actions\Inbox\CommentActions;
use App\Actions\Inbox\CommentQuery;
use App\Http\Controllers\Controller;
use App\Http\Requests\Inbox\CommentActionRequest;
use App\Http\Requests\Inbox\ListCommentsRequest;
use App\Http\Resources\Inbox\CommentPostResource;
use App\Http\Resources\Inbox\CommentResource;
use App\Models\Comment;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Comments view (Figma 05 Comments 33:2324): post rail, comment stream, detail panel.
 */
class CommentController extends Controller
{
    public function index(ListCommentsRequest $r, CommentQuery $query): Response
    {
        $filters = $r->safe()->except(['cursor', 'per_page']);
        $page = $query->comments($filters)->cursorPaginate(min((int) $r->query('per_page', 30), 100))->withQueryString();
        $selectedId = $filters['comment'] ?? null;

        return Inertia::render('inbox/comments/index', [
            'filters' => (object) $filters,
            'comments' => CommentResource::collection($page),
            'posts' => fn () => CommentPostResource::collection($query->posts($filters))->resolve($r),
            'stats' => fn () => $query->stats(),
            'selected' => $selectedId ? fn () => ($c = Comment::query()->with('channel')->find($selectedId)) ? CommentResource::make($c)->resolve($r) : null : null,
        ]);
    }

    public function reply(CommentActionRequest $r, Comment $comment, CommentActions $actions): RedirectResponse
    {
        $actions->reply($comment, $r->validated('text'), $r->boolean('private'));

        return back()->with('toast', __($r->boolean('private') ? 'inbox.toast.dm_sent' : 'inbox.toast.reply_sent'));
    }

    public function hide(CommentActionRequest $r, Comment $comment, CommentActions $actions): RedirectResponse
    {
        $actions->setHidden($comment, $r->boolean('hidden'));

        return back()->with('toast', __($r->boolean('hidden') ? 'inbox.toast.comment_hidden' : 'inbox.toast.comment_unhidden'));
    }

    /** AI draft for the reply box (JSON `{text}`). */
    public function suggest(CommentActionRequest $r, Comment $comment, CommentActions $actions): JsonResponse
    {
        return response()->json(['text' => $actions->suggest($comment)]);
    }
}
