<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\TikTok;

use App\Actions\TikTok\DisconnectTikTok;
use App\Actions\TikTok\GetTikTokStatus;
use App\Actions\TikTok\StartTikTokConnection;
use App\Actions\TikTok\TikTokCommentActions;
use App\Actions\TikTok\TikTokCommentQuery;
use App\Actions\TikTok\UpdateTikTokSettings;
use App\Enums\ChannelType;
use App\Exceptions\DomainException;
use App\Http\Controllers\Controller;
use App\Http\Requests\TikTok\HideTikTokCommentRequest;
use App\Http\Requests\TikTok\ListTikTokCommentsRequest;
use App\Http\Requests\TikTok\ListTikTokVideosRequest;
use App\Http\Requests\TikTok\ManageTikTokRequest;
use App\Http\Requests\TikTok\ReplyTikTokCommentRequest;
use App\Http\Requests\TikTok\TikTokRequest;
use App\Http\Requests\TikTok\UpdateTikTokSettingsRequest;
use App\Http\Resources\TikTok\TikTokCommentResource;
use App\Http\Resources\TikTok\TikTokDmWindowResource;
use App\Http\Resources\TikTok\TikTokStatusResource;
use App\Http\Resources\TikTok\TikTokVideoResource;
use App\Jobs\TikTok\SyncTikTokComments;
use App\Models\Channel;
use App\Models\Comment;
use App\Models\Conversation;
use App\Services\TikTok\TikTokDmWindow;
use App\Services\TikTok\TikTokVideos;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/**
 * TikTok channel for the mobile app: connection status and approval state, OAuth connect URL, settings, videos and
 * comment moderation. Comments arrive by webhook (up to ~5 min late); realtime `comment.updated` on
 * `private-workspace.{workspaceId}`. DMs (when enabled) appear in the normal inbox endpoints.
 *
 * @tags TikTok
 */
class TikTokController extends Controller
{
    /**
     * TikTok status.
     *
     * Connection, token health and the honest approval state: `approvals.comments` (Accounts API form) and
     * `approvals.dm` (Business Messaging + Data Security & Privacy Review): not_applied | pending | approved.
     */
    public function status(TikTokRequest $r, GetTikTokStatus $status): TikTokStatusResource
    {
        return TikTokStatusResource::make($status->handle(CurrentWorkspace::get()));
    }

    /**
     * Create a connect URL.
     *
     * Returns the TikTok account holder authorization URL (valid 15 minutes, single use). Open it in the system
     * browser; after consent TikTok redirects to the web callback, which returns to `TIKTOK_MOBILE_RETURN_URL`
     * (deep link) with `status=connected` or `status=error&code=...`. Owners and admins only.
     *
     * @return array{data: array{url: string, state: string, expires_at: string}}
     */
    public function connectUrl(ManageTikTokRequest $r, StartTikTokConnection $start): array
    {
        return ['data' => $start->handle(CurrentWorkspace::get(), $r->user(), 'mobile')];
    }

    /**
     * Update TikTok settings.
     *
     * `comment_reply_mode`: auto (AI posts public replies) | draft (AI only suggests) | off.
     */
    public function settings(UpdateTikTokSettingsRequest $r, UpdateTikTokSettings $update, GetTikTokStatus $status): TikTokStatusResource
    {
        $update->handle($this->channel(), $r->validated());

        return TikTokStatusResource::make($status->handle(CurrentWorkspace::get()));
    }

    /**
     * Disconnect TikTok.
     *
     * Revokes the token and stops comment/DM processing. History is kept.
     */
    public function disconnect(ManageTikTokRequest $r, DisconnectTikTok $disconnect, GetTikTokStatus $status): TikTokStatusResource
    {
        $disconnect->handle($this->channel());

        return TikTokStatusResource::make($status->handle(CurrentWorkspace::get()));
    }

    /**
     * Sync recent comments.
     *
     * Queues a reconcile poll of the latest comments on the 5 newest videos (no AI replies for backfilled comments).
     */
    public function sync(ManageTikTokRequest $r): JsonResponse
    {
        $channel = $this->channel();
        SyncTikTokComments::dispatch((string) $channel->workspace_id, (string) $channel->id);

        return response()->json(['data' => ['queued' => true]], 202);
    }

    /**
     * List TikTok videos.
     *
     * Live from TikTok (cached 10 minutes). Pagination uses TikTok's numeric `cursor` (`meta.next_cursor`).
     *
     * @return array{data: list<array<string, mixed>>, meta: array{next_cursor: ?int, has_more: bool}}
     */
    public function videos(ListTikTokVideosRequest $r, TikTokVideos $videos): array
    {
        $page = $videos->page($this->channel(), $r->filled('cursor') ? (int) $r->validated('cursor') : null, (int) ($r->validated('per_page') ?? 20));

        return [
            'data' => array_map(fn (array $video): array => TikTokVideoResource::make($video)->resolve($r), $page['videos']),
            'meta' => ['next_cursor' => $page['has_more'] ? $page['cursor'] : null, 'has_more' => $page['has_more']],
        ];
    }

    /**
     * List stored TikTok comments.
     *
     * `status`: all | unreplied | replied | hidden | failed; `video` = TikTok video id. Cursor paginated.
     */
    public function comments(ListTikTokCommentsRequest $r, TikTokCommentQuery $query): AnonymousResourceCollection
    {
        return TikTokCommentResource::collection(
            $query->handle($r->safe()->only(['status', 'video']))->cursorPaginate(min((int) $r->query('per_page', 30), 100)),
        );
    }

    /**
     * Reply to a TikTok comment.
     *
     * Public reply (max 1,200 characters), posted asynchronously; `state` becomes `replied` or `failed`.
     * 409 `CONFLICT` when already replied, `CHANNEL_NEEDS_REAUTH` when the account must be reconnected.
     */
    public function reply(ReplyTikTokCommentRequest $r, Comment $comment, TikTokCommentActions $actions): TikTokCommentResource
    {
        return TikTokCommentResource::make($actions->reply($comment, (string) $r->validated('text')));
    }

    /**
     * Hide or unhide a TikTok comment.
     *
     * TikTok does not allow deleting other people's comments; hiding is the moderation tool.
     */
    public function hide(HideTikTokCommentRequest $r, Comment $comment, TikTokCommentActions $actions): TikTokCommentResource
    {
        return TikTokCommentResource::make($actions->setHidden($comment, $r->boolean('hidden')));
    }

    /**
     * AI reply suggestion.
     *
     * Draft only (nothing is posted). 503 `AI_UNAVAILABLE` when no AI provider answers.
     *
     * @return array{data: array{text: string}}
     */
    public function suggest(TikTokRequest $r, Comment $comment, TikTokCommentActions $actions): array
    {
        return ['data' => ['text' => $actions->suggest($comment)]];
    }

    /**
     * TikTok DM window.
     *
     * How many messages the business may still send in this TikTok conversation (48 h window; 10 after the first
     * customer message; unlimited after a customer reply; 3 after 48 h of silence; never a business-started chat).
     */
    public function window(TikTokRequest $r, Conversation $conversation): TikTokDmWindowResource
    {
        if ($conversation->channel_type !== ChannelType::Tiktok) {
            throw DomainException::make('NOT_FOUND', __('tiktok.errors.not_tiktok_conversation'), 404);
        }

        return TikTokDmWindowResource::make(TikTokDmWindow::for($conversation));
    }

    private function channel(): Channel
    {
        $channel = GetTikTokStatus::channel();
        if ($channel === null || $channel->disconnected_at !== null) {
            throw DomainException::make('TIKTOK_NOT_CONNECTED', __('tiktok.errors.not_connected'), 404);
        }

        return $channel;
    }
}
