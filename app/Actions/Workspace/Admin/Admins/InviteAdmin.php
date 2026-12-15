<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Admin\Admins;

use App\Enums\ActorType;
use App\Enums\InvitationStatus;
use App\Enums\PlatformRole;
use App\Exceptions\DomainException;
use App\Mail\Workspace\AdminInvitationMail;
use App\Models\PlatformAdmin;
use App\Models\PlatformAdminInvitation;
use App\Models\User;
use App\Support\Audit;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;

/**
 * Invite an operator to the admin console with a role (Super Admin only). Re-inviting an email replaces
 * its pending invite. Emails a plain token; only its sha256 is stored.
 */
final class InviteAdmin
{
    public function handle(User $actor, string $email, PlatformRole $role, ?string $reason = null): PlatformAdminInvitation
    {
        AdminGuard::assertSuperAdmin($actor);

        $email = Str::lower(trim($email));

        $existing = User::query()->whereRaw('lower(email) = ?', [$email])->first();
        if ($existing !== null && $existing->is_platform_admin
            && PlatformAdmin::query()->where('user_id', $existing->id)->exists()) {
            throw DomainException::make('ALREADY_ADMIN', __('admin_admins.errors.already_admin', ['email' => $email]), 409, [
                'email' => [__('admin_admins.errors.already_admin', ['email' => $email])],
            ]);
        }

        $token = Str::random(48);

        $invitation = DB::transaction(function () use ($actor, $email, $role, $reason, $token): PlatformAdminInvitation {
            PlatformAdminInvitation::query()->pending()->whereRaw('lower(email) = ?', [$email])
                ->update(['status' => InvitationStatus::Canceled, 'updated_at' => now()]);

            $invitation = PlatformAdminInvitation::query()->create([
                'email' => $email,
                'role' => $role,
                'token' => hash('sha256', $token),
                'status' => InvitationStatus::Pending,
                'reason' => $reason,
                'invited_by' => $actor->getKey(),
                'expires_at' => now()->addDays(PlatformAdminInvitation::TTL_DAYS),
                'last_sent_at' => now(),
            ]);

            Audit::record('admin.admin_invited', $invitation, ['email' => $email, 'role' => $role->value],
                reason: $reason, actor: ActorType::PlatformAdmin);

            return $invitation;
        });

        Mail::to($email)->send(new AdminInvitationMail($invitation->setRelation('inviter', $actor), $token));

        return $invitation;
    }
}
