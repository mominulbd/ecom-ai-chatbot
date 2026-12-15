<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Admin\Admins;

use App\Enums\ActorType;
use App\Enums\InvitationStatus;
use App\Exceptions\DomainException;
use App\Models\PlatformAdmin;
use App\Models\PlatformAdminInvitation;
use App\Models\User;
use App\Support\Audit;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

/**
 * Accept an admin invite. A signed-in user must own the invited email; a guest creates an account
 * (the email is verified by the token). Either way the user gets `is_platform_admin = true` and a
 * `platform_admins` row with the invited role (a deactivated row is reactivated).
 */
final class AcceptAdminInvite
{
    /**
     * @param  array{name?: string, password?: string}  $account  required when `$user` is null
     */
    public function handle(PlatformAdminInvitation $invitation, ?User $user, array $account = []): User
    {
        self::assertUsable($invitation);

        if ($user !== null && Str::lower($user->email) !== Str::lower($invitation->email)) {
            throw DomainException::make('INVITE_EMAIL_MISMATCH', __('admin_admins.errors.invite_email_mismatch', ['email' => $invitation->email]), 403);
        }

        return DB::transaction(function () use ($invitation, $user, $account): User {
            if ($user === null) {
                if (User::query()->whereRaw('lower(email) = ?', [Str::lower($invitation->email)])->exists()) {
                    throw DomainException::make('INVITE_ACCOUNT_EXISTS', __('admin_admins.errors.invite_account_exists', ['email' => $invitation->email]), 409);
                }

                $user = new User;
                $user->forceFill([
                    'name' => (string) ($account['name'] ?? Str::before($invitation->email, '@')),
                    'email' => $invitation->email,
                    'password' => Hash::make((string) ($account['password'] ?? Str::random(40))),
                    'email_verified_at' => now(),
                    'locale' => 'en',
                ]);
            }

            $user->forceFill(['is_platform_admin' => true])->save();

            $admin = PlatformAdmin::query()->updateOrCreate(['user_id' => $user->id], [
                'role' => $invitation->role,
                'created_by' => $invitation->invited_by,
                'deactivated_at' => null,
                'deactivated_reason' => null,
                'deactivated_by' => null,
            ]);
            $user->setRelation('platformAdmin', $admin);

            $invitation->forceFill([
                'status' => InvitationStatus::Accepted,
                'accepted_at' => now(),
                'accepted_user_id' => $user->id,
            ])->save();

            Audit::record('admin.admin_invite_accepted', $admin, ['email' => $invitation->email, 'role' => $invitation->role->value, 'invitation_id' => $invitation->id],
                actor: ActorType::User);

            return $user;
        });
    }

    public static function assertUsable(PlatformAdminInvitation $invitation): void
    {
        if ($invitation->status !== InvitationStatus::Pending) {
            throw DomainException::make('INVITE_INVALID', __('admin_admins.errors.invite_invalid'), 410);
        }

        if ($invitation->isExpired()) {
            throw DomainException::make('INVITE_EXPIRED', __('admin_admins.errors.invite_expired'), 410);
        }
    }
}
