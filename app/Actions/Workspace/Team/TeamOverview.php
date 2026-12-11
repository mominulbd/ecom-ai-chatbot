<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Team;

use App\Enums\InvitationStatus;
use App\Enums\MemberRole;
use App\Models\Invitation;
use App\Models\Membership;
use App\Models\Workspace;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Team page data: members (owner → admins → agents, with today's chats), pending invitations and the summary KPIs.
 */
final class TeamOverview
{
    /**
     * @return Collection<int, Membership>
     */
    public function members(Workspace $workspace): Collection
    {
        $startOfDay = CarbonImmutable::now($workspace->timezone ?: 'Asia/Dhaka')->startOfDay()->utc();

        $chats = DB::table('conversations')
            ->where('workspace_id', $workspace->getKey())
            ->whereNotNull('assignee_user_id')
            ->where('last_message_at', '>=', $startOfDay)
            ->groupBy('assignee_user_id')
            ->selectRaw('assignee_user_id, count(*) as chats')
            ->pluck('chats', 'assignee_user_id');

        $rank = [MemberRole::Owner->value => 0, MemberRole::Admin->value => 1, MemberRole::Agent->value => 2];

        return Membership::query()
            ->where('workspace_id', $workspace->getKey())
            ->with('user')
            ->orderBy('created_at')
            ->get()
            ->each(fn (Membership $m) => $m->setAttribute('chats_today', (int) ($chats[$m->user_id] ?? 0)))
            ->sortBy(fn (Membership $m): int => $rank[$m->role->value])
            ->values();
    }

    /**
     * @return Collection<int, Invitation>
     */
    public function pendingInvitations(): Collection
    {
        return Invitation::query()
            ->where('status', InvitationStatus::Pending)
            ->with('inviter:id,name')
            ->latest()
            ->get();
    }

    /**
     * @param  Collection<int, Membership>  $members
     * @return array<string, int>
     */
    public function summary(Workspace $workspace, Collection $members, int $pendingInvitations): array
    {
        $onlineSince = now()->subMinutes(10);

        $waitingHuman = DB::table('conversations')
            ->where('workspace_id', $workspace->getKey())
            ->where('status', '!=', 'closed')
            ->where('ai_mode', 'human')
            ->count();

        return [
            'members' => $members->count(),
            'pending_invitations' => $pendingInvitations,
            'seat_limit' => TeamRules::MAX_MEMBERS,
            'online' => $members->filter(fn (Membership $m): bool => $m->availability->value === 'online'
                || ($m->last_active_at !== null && $m->last_active_at->gt($onlineSince)))->count(),
            'waiting_human' => $waitingHuman,
            'two_factor_off' => $members->filter(fn (Membership $m): bool => $m->user->two_factor_confirmed_at === null)->count(),
        ];
    }
}
