<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Admin\Channels;

use App\Enums\ActorType;
use App\Enums\MemberRole;
use App\Exceptions\DomainException;
use App\Models\AuditLog;
use App\Models\Channel;
use App\Models\Membership;
use App\Notifications\Admin\ChannelAttentionNotification;
use App\Support\Audit;
use Carbon\CarbonInterface;

/**
 * Admin console · "Notify tenant": tells the workspace owner and admins (in-app + email, in each person's own
 * locale) that a channel needs attention, with a deep link to Channels. At most once per channel per 24 h;
 * the audit trail (`admin.channel_tenant_notified`) is the source of truth for the limit.
 */
final class NotifyChannelTenant
{
    public const string AUDIT_ACTION = 'admin.channel_tenant_notified';

    public const int COOLDOWN_HOURS = 24;

    /**
     * @return int number of people notified
     */
    public function handle(Channel $channel, string $reason): int
    {
        $last = self::lastNotifiedAt($channel);
        if ($last !== null && $last->gt(now()->subHours(self::COOLDOWN_HOURS))) {
            throw DomainException::make('RATE_LIMITED', __('admin_channels.toast.notify_rate_limited', [
                'name' => $channel->name,
                'when' => $last->copy()->addHours(self::COOLDOWN_HOURS)->diffForHumans(),
            ]), 429);
        }

        $memberships = Membership::query()
            ->where('workspace_id', $channel->workspace_id)
            ->whereIn('role', [MemberRole::Owner->value, MemberRole::Admin->value])
            ->with('user')
            ->get();

        $sent = 0;
        foreach ($memberships as $membership) {
            $user = $membership->user;
            $user->notify((new ChannelAttentionNotification($channel))->locale($user->locale->value ?? 'bn'));
            $sent++;
        }

        Audit::record(self::AUDIT_ACTION, $channel, [
            'type' => $channel->type->value,
            'status' => $channel->status->value,
            'recipients' => $sent,
        ], reason: $reason, actor: ActorType::PlatformAdmin, workspaceId: (string) $channel->workspace_id);

        return $sent;
    }

    public static function lastNotifiedAt(Channel $channel): ?CarbonInterface
    {
        /** @var AuditLog|null $row */
        $row = AuditLog::query()
            ->where('action', self::AUDIT_ACTION)
            ->where('target_id', (string) $channel->getKey())
            ->latest('created_at')
            ->first(['created_at']);

        return $row?->created_at;
    }
}
