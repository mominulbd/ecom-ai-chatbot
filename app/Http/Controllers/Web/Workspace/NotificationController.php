<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Workspace;

use App\Actions\Workspace\Notifications\NotificationQuery;
use App\Http\Controllers\Controller;
use App\Http\Resources\Workspace\NotificationResource;
use App\Services\Workspace\NotificationCounter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Notification centre (Figma 17 Flow A) and the bell dropdown feed.
 */
class NotificationController extends Controller
{
    public function index(Request $request, NotificationQuery $query): Response
    {
        $filter = $request->validate(['filter' => ['nullable', Rule::in(['all', 'unread', ...NotificationQuery::KINDS])]])['filter'] ?? 'all';

        return Inertia::render('workspace/notifications/index', [
            'filter' => $filter,
            'notifications' => NotificationResource::collection(
                $query->for($request->user(), $filter)->cursorPaginate(20)->withQueryString()
            ),
            'unread' => NotificationCounter::unread($request->user()),
        ]);
    }

    /** JSON feed for the bell dropdown (latest 10 + unread count). */
    public function recent(Request $request, NotificationQuery $query): JsonResponse
    {
        $filter = $request->query('filter') === 'unread' ? 'unread' : null;

        return response()->json([
            'data' => NotificationResource::collection($query->for($request->user(), $filter)->limit(10)->get())->resolve($request),
            'unread' => NotificationCounter::unread($request->user()),
        ]);
    }

    public function read(Request $request, string $notification, NotificationQuery $query): RedirectResponse|JsonResponse
    {
        $model = $query->markRead($request->user(), $query->find($request->user(), $notification));

        if ($request->wantsJson() && ! $request->header('X-Inertia')) {
            return response()->json(['data' => NotificationResource::make($model)->resolve($request), 'unread' => NotificationCounter::unread($request->user())]);
        }

        $url = $model->data['url'] ?? null;

        return $request->boolean('open') && is_string($url) && str_starts_with($url, '/') ? redirect($url) : back();
    }

    public function readAll(Request $request, NotificationQuery $query): RedirectResponse|JsonResponse
    {
        $query->markAllRead($request->user());

        if ($request->wantsJson() && ! $request->header('X-Inertia')) {
            return response()->json(['unread' => 0]);
        }

        return back()->with('toast', __('workspace.notifications.toasts.all_read'));
    }
}
