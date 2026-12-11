<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Team;

use App\Enums\InvitationStatus;
use App\Enums\MemberRole;
use App\Exceptions\DomainException;
use App\Mail\Workspace\InvitationMail;
use App\Models\Invitation;
use App\Models\User;
use App\Models\Workspace;
use App\Services\Billing\Entitlements;
use App\Support\Audit;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;

/**
 * Invites one or more emails with a role. Re-inviting an email replaces its pending invitation.
 * Sends the invitation email with a plain token (only its sha256 is stored).
 */
final class InviteMembers
{
    /**
     * @param  list<string>  $emails
     * @return Collection<int, Invitation>
     */
    public function handle(Workspace $workspace, User $actor, array $emails, MemberRole $role): Collection
    {
        TeamRules::assertCanGrant(CurrentWorkspace::role() ?? $actor->roleIn($workspace), $role);

        $emails = collect($emails)->map(fn (string $e): string => Str::lower(trim($e)))->filter()->unique()->values();

        $existing = User::query()
            ->whereIn(DB::raw('lower(email)'), $emails->all())
            ->whereHas('memberships', fn ($q) => $q->where('workspace_id', $workspace->getKey()))
            ->pluck('email')->map(fn ($e) => Str::lower($e));

        if ($existing->isNotEmpty()) {
            throw DomainException::make('ALREADY_MEMBER', __('workspace.team.errors.already_member', ['email' => $existing->first()]), 409, [
                'emails' => [__('workspace.team.errors.already_member', ['email' => $existing->first()])],
            ]);
        }

        $members = $workspace->memberships()->count();
        $pending = Invitation::query()->where('status', InvitationStatus::Pending)->where('expires_at', '>', now())
            ->whereNotIn('email', $emails->all())->count();

        if ($members + $pending + $emails->count() > TeamRules::MAX_MEMBERS) {
            throw DomainException::make('MEMBER_LIMIT', __('workspace.team.errors.member_limit', ['limit' => TeamRules::MAX_MEMBERS]), 422, [
                'emails' => [__('workspace.team.errors.member_limit', ['limit' => TeamRules::MAX_MEMBERS])],
            ]);
        }

        // Billing (additive): plan seat limit incl. pending invitations (no-op until plans are seeded).
        app(Entitlements::class)->ensure($workspace, 'seats', $emails->count());

        if ($pending + $emails->count() > TeamRules::MAX_PENDING_INVITATIONS) {
            throw DomainException::make('RATE_LIMITED', __('workspace.team.errors.pending_limit'), 429);
        }

        return $emails->map(function (string $email) use ($workspace, $actor, $role): Invitation {
            $token = Str::random(48);

            $invitation = DB::transaction(function () use ($email, $actor, $role, $token): Invitation {
                Invitation::query()->where('email', $email)->where('status', InvitationStatus::Pending)
                    ->update(['status' => InvitationStatus::Canceled, 'updated_at' => now()]);

                $invitation = Invitation::query()->create([
                    'email' => $email,
                    'role' => $role,
                    'token' => hash('sha256', $token),
                    'status' => InvitationStatus::Pending,
                    'expires_at' => now()->addDays(TeamRules::INVITATION_TTL_DAYS),
                    'inviter_id' => $actor->getKey(),
                ]);

                Audit::record('invitation.created', $invitation, ['email' => $email, 'role' => $role->value]);

                return $invitation;
            });

            Mail::to($email)->send(new InvitationMail($invitation->setRelation('inviter', $actor), $workspace, $token));

            return $invitation;
        });
    }
}
