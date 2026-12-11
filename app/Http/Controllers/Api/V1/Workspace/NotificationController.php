<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Workspace;

use App\Actions\Workspace\Notifications\NotificationQuery;
use App\Http\Controllers\Controller;
use App\Http\Resources\Workspace\NotificationResource;
use App\Services\Workspace\NotificationCounter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;

/**
 * In-app notifications for the signed-in user in the current workspace. New ones are also broadcast on
 * `private-user.{userId}` as `notification.created`.
 *
 * @tags Notifications
 */
class NotificationController extends Controller
{
    /**
     * List notifications.
     *
     * Newest first. `filter`: all (default), unread, handoff, order, channel_reauth, invite_accepted.
     */
    public function index(Request $request, NotificationQuery $query): AnonymousResourceCollection
    {
        $filter = $request->validate([
            'filter' => ['nullable', Rule::in(['all', 'unread', ...NotificationQuery::KINDS])],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        return NotificationResource::collection(
            $query->for($request->user(), $filter['filter'] ?? null)->cursorPaginate((int) ($filter['per_page'] ?? 30))
        )->additional(['unread' => NotificationCounter::unread($request->user())]);
    }

    /**
     * Unread count.
     *
     * @response array{unread: int}
     */
    public function unreadCount(Request $request): JsonResponse
    {
        return response()->json(['unread' => NotificationCounter::unread($request->user())]);
    }

    /**
     * Mark one as read.
     */
    public function read(Request $request, string $notification, NotificationQuery $query): NotificationResource
    {
        return NotificationResource::make($query->markRead($request->user(), $query->find($request->user(), $notification)));
    }

    /**
     * Mark all as read.
     *
     * @response array{unread: int}
     */
    public function readAll(Request $request, NotificationQuery $query): JsonResponse
    {
        $query->markAllRead($request->user());

        return response()->json(['unread' => 0]);
    }
}
