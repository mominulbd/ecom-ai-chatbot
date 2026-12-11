<?php

declare(strict_types=1);

namespace App\Notifications;

use App\Actions\Workspace\Settings\NotificationPreferences;
use App\Enums\MemberRole;
use App\Models\Membership;
use App\Models\Workspace;
use App\Notifications\Channels\WorkspaceDatabaseChannel;
use App\Support\BanglaDigits;
use App\Support\Money;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\BroadcastMessage;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Collection;

/**
 * Base class for in-app notifications (notification centre + bell), stored in `notifications` and broadcast
 * on `private-user.{id}` as `notification.created`.
 *
 * The stored data is locale-neutral: `kind`, `title_key`/`body_key` (lang keys) + `params`, `url`, `workspace_id`.
 * NotificationResource renders the text in the reader's current locale.
 *
 * Send to the members of a workspace (respecting each member's in-app preference for `kind`):
 *
 *     NewOrderNotification::make($order)->notifyMembers($workspace, roles: [MemberRole::Owner, MemberRole::Admin]);
 *     $user->notify(new InvitationAcceptedNotification($membership));
 *
 * Kinds: handoff, channel_reauth, order, invite_accepted (see lang workspace.notifications.kinds).
 */
abstract class WorkspaceNotification extends Notification
{
    use Queueable;

    /** Preference key / icon kind, e.g. 'handoff'. */
    abstract public function kind(): string;

    abstract public function workspaceId(): string;

    /** Lang key for the title, e.g. 'workspace.notifications.messages.handoff.title'. */
    abstract public function titleKey(): string;

    abstract public function bodyKey(): string;

    /** @return array<string, string|int> Parameters for title/body. */
    abstract public function params(): array;

    /** Relative URL the notification opens. */
    abstract public function url(): string;

    /** @return array<string, mixed> Extra data (ids) for clients. */
    public function meta(): array
    {
        return [];
    }

    /**
     * @return list<string|class-string>
     */
    public function via(object $notifiable): array
    {
        return [WorkspaceDatabaseChannel::class, 'broadcast'];
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(object $notifiable): array
    {
        return [
            'workspace_id' => $this->workspaceId(),
            'kind' => $this->kind(),
            'title_key' => $this->titleKey(),
            'body_key' => $this->bodyKey(),
            'params' => $this->params(),
            'url' => $this->url(),
            'meta' => $this->meta(),
        ];
    }

    public function toBroadcast(object $notifiable): BroadcastMessage
    {
        return new BroadcastMessage([
            'id' => $this->id,
            ...$this->toArray($notifiable),
            'title' => __($this->titleKey(), self::renderParams($this->params())),
            'body' => __($this->bodyKey(), self::renderParams($this->params())),
        ]);
    }

    /**
     * Turn stored params into display params in the current locale: `role` → translated role,
     * `total_minor` → `total` (৳ formatted), numbers localized.
     *
     * @param  array<string, mixed>  $params
     * @return array<string, string>
     */
    public static function renderParams(array $params): array
    {
        $locale = app()->getLocale();
        $out = [];

        foreach ($params as $key => $value) {
            $out[$key] = is_int($value) || is_float($value) ? BanglaDigits::localize($value, $locale) : (string) $value;
        }

        if (isset($params['role']) && is_string($params['role'])) {
            $out['role'] = __('workspace.team.roles.'.$params['role']);
        }

        if (isset($params['total_minor'])) {
            $out['total'] = Money::format((int) $params['total_minor'], $locale);
        }

        if (isset($params['number'])) {
            $out['number'] = (string) $params['number']; // order numbers stay Latin
        }

        return $out;
    }

    public function broadcastType(): string
    {
        return 'notification.created';
    }

    /**
     * Notify the workspace members (optionally only some roles) who have in-app notifications on for this kind.
     *
     * @param  list<MemberRole|string>|null  $roles
     * @param  list<string>  $exceptUserIds
     */
    public function notifyMembers(Workspace $workspace, ?array $roles = null, array $exceptUserIds = []): void
    {
        /** @var Collection<int, Membership> $memberships */
        $memberships = Membership::query()
            ->where('workspace_id', $workspace->getKey())
            ->when($roles !== null, fn ($q) => $q->whereIn('role', array_map(fn ($r) => $r instanceof \BackedEnum ? $r->value : (string) $r, $roles)))
            ->whereNotIn('user_id', $exceptUserIds)
            ->with('user')
            ->get();

        foreach ($memberships as $membership) {
            if (self::wantsInApp($membership, $this->kind())) {
                $membership->user->notify(clone $this);
            }
        }
    }

    public static function wantsInApp(Membership $membership, string $kind): bool
    {
        // Settings › Notifications stores the member's choices; its event key for orders is `new_order`.
        $event = $kind === 'order' ? 'new_order' : $kind;

        if (class_exists(NotificationPreferences::class)) {
            return NotificationPreferences::allows($membership, $event, 'in_app');
        }

        return true;
    }
}
