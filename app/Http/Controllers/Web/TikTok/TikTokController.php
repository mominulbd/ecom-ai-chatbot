<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\TikTok;

use App\Actions\TikTok\CompleteTikTokConnection;
use App\Actions\TikTok\DisconnectTikTok;
use App\Actions\TikTok\GetTikTokStatus;
use App\Actions\TikTok\StartTikTokConnection;
use App\Actions\TikTok\TikTokCommentQuery;
use App\Actions\TikTok\UpdateTikTokSettings;
use App\Exceptions\DomainException;
use App\Http\Controllers\Controller;
use App\Http\Requests\TikTok\ManageTikTokRequest;
use App\Http\Requests\TikTok\TikTokRequest;
use App\Http\Requests\TikTok\UpdateTikTokSettingsRequest;
use App\Http\Resources\TikTok\TikTokCommentResource;
use App\Http\Resources\TikTok\TikTokStatusResource;
use App\Jobs\TikTok\SyncTikTokComments;
use App\Models\Channel;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\Response as SymfonyResponse;

/**
 * TikTok channel: management page, status JSON for the channels-overview card, OAuth connect/callback, settings.
 */
class TikTokController extends Controller
{
    public function index(TikTokRequest $r, GetTikTokStatus $status, TikTokCommentQuery $comments): Response
    {
        $filter = in_array($r->query('status'), ['all', 'unreplied', 'replied', 'hidden', 'failed'], true) ? (string) $r->query('status') : 'all';
        $page = $comments->handle(['status' => $filter])->cursorPaginate(20);

        return Inertia::render('tiktok/index', [
            'status' => TikTokStatusResource::make($status->handle(CurrentWorkspace::get()))->resolve($r),
            'comments' => [
                'data' => TikTokCommentResource::collection($page->getCollection())->resolve($r),
                'next_cursor' => $page->nextCursor()?->encode(),
            ],
            'filter' => $filter,
            'justConnected' => $r->boolean('connected'),
            'canManage' => (bool) $r->user()?->can('manage-workspace'),
        ]);
    }

    /** JSON for the TikTok card on the channels overview (no props, fetched client-side). */
    public function status(TikTokRequest $r, GetTikTokStatus $status): TikTokStatusResource
    {
        return TikTokStatusResource::make($status->handle(CurrentWorkspace::get()));
    }

    public function connect(ManageTikTokRequest $r, StartTikTokConnection $start): SymfonyResponse
    {
        $url = $start->handle(CurrentWorkspace::get(), $r->user(), 'web')['url'];

        return $r->header('X-Inertia') ? Inertia::location($url) : redirect()->away($url);
    }

    /**
     * TikTok redirects here (registered as ".../tiktok/callback/"). Runs without session auth: the one-time state
     * identifies the workspace and user, so mobile-started connections work too.
     */
    public function callback(Request $r, CompleteTikTokConnection $complete): RedirectResponse
    {
        $state = $r->string('state')->value() ?: null;
        $ctx = $state !== null ? Cache::get(StartTikTokConnection::cacheKey($state)) : null;
        $source = is_array($ctx) ? (string) ($ctx['source'] ?? 'web') : 'web';

        try {
            $result = $complete->handle(
                $state,
                $r->string('code')->value() ?: $r->string('auth_code')->value(),
                $r->string('error')->value() ?: null,
            );
        } catch (DomainException $e) {
            $mobile = (string) config('services.tiktok.mobile_return_url');
            if ($mobile !== '' && $source === 'mobile') {
                return redirect()->away($mobile.(str_contains($mobile, '?') ? '&' : '?').http_build_query(['status' => 'error', 'code' => $e->errorCode]));
            }

            return to_route('tiktok.index')->with('toast', ['type' => 'error', 'message' => $e->getMessage(), 'code' => $e->errorCode]);
        }

        $mobile = (string) config('services.tiktok.mobile_return_url');
        if ($result['source'] === 'mobile' && $mobile !== '') {
            return redirect()->away($mobile.(str_contains($mobile, '?') ? '&' : '?').http_build_query(['status' => 'connected', 'channel_id' => $result['channel']->id]));
        }

        return to_route('tiktok.index', ['connected' => 1]);
    }

    public function settings(UpdateTikTokSettingsRequest $r, UpdateTikTokSettings $update): RedirectResponse
    {
        $update->handle($this->channel(), $r->validated());

        return back()->with('toast', __('tiktok.settings_saved'));
    }

    public function sync(ManageTikTokRequest $r): RedirectResponse
    {
        $channel = $this->channel();
        SyncTikTokComments::dispatch((string) $channel->workspace_id, (string) $channel->id);

        return back()->with('toast', ['type' => 'info', 'message' => __('tiktok.sync_started')]);
    }

    public function disconnect(ManageTikTokRequest $r, DisconnectTikTok $disconnect): RedirectResponse
    {
        $disconnect->handle($this->channel());

        return back()->with('toast', __('tiktok.disconnected'));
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
