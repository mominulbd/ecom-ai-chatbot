<?php

declare(strict_types=1);

use App\Actions\Workspace\Admin\Admins\AdminGuard;
use App\Actions\Workspace\Admin\Admins\InviteAdmin;
use App\Enums\InvitationStatus;
use App\Enums\PlatformRole;
use App\Exceptions\DomainException;
use App\Mail\Workspace\AdminInvitationMail;
use App\Models\AuditLog;
use App\Models\PlatformAdmin;
use App\Models\PlatformAdminInvitation;
use App\Models\User;
use App\Services\Workspace\AdminPermissionMatrix;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;

/*
| Admin console · Admin users & roles (§6.3 #23): list, invite + accept, role change, deactivate /
| reactivate, session revoke, permission matrix, guard rails.
*/

beforeEach(function (): void {
    // routes/admin-invite.php is not required from routes/web.php yet (integration request).
    if (! Route::has('admin-invite.show')) {
        Route::middleware('web')->group(base_path('routes/admin-invite.php'));
        app('router')->getRoutes()->refreshNameLookups();
    }
});

function adm_make(PlatformRole $role = PlatformRole::SuperAdmin, array $attrs = []): User
{
    $user = User::factory()->platformAdmin()->create($attrs);
    PlatformAdmin::query()->create(['user_id' => $user->id, 'role' => $role]);

    return $user;
}

function adm_row(User $user): PlatformAdmin
{
    return PlatformAdmin::query()->where('user_id', $user->id)->firstOrFail();
}

function adm_audits(string $action): int
{
    return CurrentWorkspace::bypass(fn () => AuditLog::query()->where('action', $action)->count());
}

function adm_session(User $user, string $id, ?int $lastActivity = null): void
{
    DB::table('sessions')->insert([
        'id' => $id,
        'user_id' => $user->id,
        'ip_address' => '127.0.0.1',
        'user_agent' => 'test',
        'payload' => base64_encode('a:0:{}'),
        'last_activity' => $lastActivity ?? now()->getTimestamp(),
    ]);
}

function adm_invite(User $inviter, string $email = 'mehedi@ecomaichat.test', PlatformRole $role = PlatformRole::Support): array
{
    $token = Str::random(48);
    $invitation = PlatformAdminInvitation::query()->create([
        'email' => $email,
        'role' => $role,
        'token' => hash('sha256', $token),
        'status' => InvitationStatus::Pending,
        'invited_by' => $inviter->id,
        'expires_at' => now()->addDays(7),
        'last_sent_at' => now(),
    ]);

    return [$invitation, $token];
}

it('forbids admin users & roles to non-admins', function (): void {
    $this->actingAsMember();
    $super = adm_make();
    $row = adm_row($super);
    [$invitation] = adm_invite($super);

    $this->get(route('admin.admins.index'))->assertForbidden();
    $this->get(route('admin.admins.roles'))->assertForbidden();
    $this->post(route('admin.admins.invites.store'), ['email' => 'x@y.test', 'role' => 'support', 'reason' => 'Hiring now'])->assertForbidden();
    $this->post(route('admin.admins.invites.resend', $invitation))->assertForbidden();
    $this->delete(route('admin.admins.invites.destroy', $invitation))->assertForbidden();
    $this->patch(route('admin.admins.role', $row), ['role' => 'support', 'reason' => 'Because'])->assertForbidden();
    $this->post(route('admin.admins.deactivate', $row), ['reason' => 'Left the company'])->assertForbidden();
    $this->post(route('admin.admins.reactivate', $row), ['reason' => 'Came back'])->assertForbidden();
    $this->delete(route('admin.admins.sessions.destroy', $row))->assertForbidden();

    expect(adm_row($super)->role)->toBe(PlatformRole::SuperAdmin)->and(adm_row($super)->deactivated_at)->toBeNull();
});

it('lists admins, pending invites and deactivated admins', function (): void {
    $me = adm_make(attrs: ['name' => 'Tanvir Ahmed']);
    $support = adm_make(PlatformRole::Support, ['name' => 'Sadia Karim']);
    $gone = adm_make(PlatformRole::Engineer, ['name' => 'Old Engineer']);
    adm_row($gone)->forceFill(['deactivated_at' => now(), 'deactivated_reason' => 'Left'])->save();
    adm_make(PlatformRole::Auditor, ['name' => 'Rumana Chowdhury', 'two_factor_secret' => null, 'two_factor_recovery_codes' => null, 'two_factor_confirmed_at' => null]);
    adm_session($support, 'sess-support-1');
    adm_session($support, 'sess-support-2');
    adm_session($support, 'sess-support-old', now()->subDays(3)->getTimestamp());
    adm_invite($me);

    $this->actingAs($me)->get(route('admin.admins.index'))->assertOk()
        ->assertInertia(fn (Assert $p) => $p->component('admin/admins/index')
            ->where('tab', 'users')
            ->has('admins', 3)
            ->where('admins.0.name', 'Tanvir Ahmed')
            ->where('admins.0.is_self', true)
            ->where('admins.0.role_label', 'Super Admin')
            ->where('admins.0.two_factor_enabled', true)
            ->where('admins.1.name', 'Sadia Karim')
            ->where('admins.1.sessions_count', 2)
            ->where('admins.2.two_factor_enabled', false)
            ->has('deactivated', 1)
            ->where('deactivated.0.deactivated_reason', 'Left')
            ->has('invites', 1)
            ->where('invites.0.email', 'mehedi@ecomaichat.test')
            ->where('counts.users', 3)
            ->where('counts.roles', 7)
            ->where('counts.invites', 1)
            ->where('counts.deactivated', 1)
            ->where('counts.without_2fa', 1)
            ->where('me.is_super_admin', true)
            ->has('roles', 7)
            ->has('counters.admin_channels'));
});

it('renders the read-only permission matrix from config', function (): void {
    config(['admin_permissions' => [
        'roles' => ['super_admin' => 'Super Admin', 'support' => 'Support'],
        'modules' => ['overview' => 'Overview', 'tenants' => 'Tenants & detail', 'admins' => 'Admin users & roles'],
        'matrix' => [
            'super_admin' => '*',
            'support' => ['overview' => 'view', 'tenants' => 'edit'],
        ],
    ]]);

    $this->actingAs(adm_make())->get(route('admin.admins.roles'))->assertOk()
        ->assertInertia(fn (Assert $p) => $p->component('admin/admins/roles')
            ->where('matrix.source', 'config')
            ->has('matrix.roles', 7)
            ->has('matrix.modules', 3)
            ->where('matrix.modules.0.levels.super_admin', 'approve')
            ->where('matrix.modules.0.levels.support', 'view')
            ->where('matrix.modules.1.levels.support', 'edit')
            ->where('matrix.modules.2.levels.support', 'none')
            ->where('matrix.modules.2.levels.auditor', 'none')
            ->where('counts.super_admin', 1));
});

it('falls back to the spec matrix when the permission config is missing', function (): void {
    $admin = adm_make();
    config(['admin_permissions' => []]);

    $this->actingAs($admin);
    $matrix = AdminPermissionMatrix::build();

    expect($matrix['source'])->toBe('default')
        ->and($matrix['modules'])->toHaveCount(21)
        ->and(collect($matrix['modules'])->firstWhere('key', 'audit')['levels']['auditor'])->toBe('view')
        ->and(collect($matrix['modules'])->firstWhere('key', 'admins')['levels']['support'])->toBe('none');
});

it('invites an admin by email with a role, a reason and an emailed token', function (): void {
    Mail::fake();
    $me = adm_make();

    $this->actingAs($me)->post(route('admin.admins.invites.store'), [
        'email' => 'Mehedi@EcomAIChat.test',
        'role' => 'support',
        'reason' => 'Hiring: weekend support shift (HR-118)',
    ])->assertRedirect(route('admin.admins.index', ['tab' => 'invites']))->assertSessionHas('toast');

    $invitation = PlatformAdminInvitation::query()->sole();
    expect($invitation->email)->toBe('mehedi@ecomaichat.test')
        ->and($invitation->role)->toBe(PlatformRole::Support)
        ->and($invitation->status)->toBe(InvitationStatus::Pending)
        ->and($invitation->reason)->toBe('Hiring: weekend support shift (HR-118)')
        ->and($invitation->expires_at->greaterThan(now()->addDays(6)))->toBeTrue()
        ->and(adm_audits('admin.admin_invited'))->toBe(1);

    Mail::assertSent(AdminInvitationMail::class, function (AdminInvitationMail $mail) use ($invitation): bool {
        $url = $mail->content()->with['url'];
        $token = Str::afterLast($url, '/');

        return $mail->hasTo('mehedi@ecomaichat.test') && hash('sha256', $token) === $invitation->getRawOriginal('token');
    });

    $audit = CurrentWorkspace::bypass(fn () => AuditLog::query()->where('action', 'admin.admin_invited')->sole());
    expect($audit->reason)->toBe('Hiring: weekend support shift (HR-118)')->and($audit->actor_user_id)->toBe($me->id);
});

it('validates the invite and refuses existing admins', function (): void {
    Mail::fake();
    $me = adm_make();
    $other = adm_make(PlatformRole::Support, ['email' => 'sadia@ecomaichat.test']);

    $this->actingAs($me)->post(route('admin.admins.invites.store'), ['email' => 'not-an-email', 'role' => 'wizard', 'reason' => ''])
        ->assertSessionHasErrors(['email', 'role', 'reason']);

    $this->post(route('admin.admins.invites.store'), ['email' => $other->email, 'role' => 'billing', 'reason' => 'Second role please'])
        ->assertRedirect()->assertSessionHas('toast.code', 'ALREADY_ADMIN');

    expect(PlatformAdminInvitation::query()->count())->toBe(0);
    Mail::assertNothingSent();
});

it('re-inviting an email replaces its pending invite', function (): void {
    Mail::fake();
    $me = adm_make();
    [$old] = adm_invite($me, 'imran@ecomaichat.test');

    $this->actingAs($me)->post(route('admin.admins.invites.store'), ['email' => 'imran@ecomaichat.test', 'role' => 'content_manager', 'reason' => 'Tutorial CMS owner'])
        ->assertRedirect();

    expect($old->refresh()->status)->toBe(InvitationStatus::Canceled)
        ->and(PlatformAdminInvitation::query()->pending()->sole()->role)->toBe(PlatformRole::ContentManager);
});

it('enforces super admin in the actions, not only in the middleware', function (): void {
    Mail::fake();
    $support = adm_make(PlatformRole::Support);

    expect(fn () => app(InviteAdmin::class)->handle($support, 'x@ecomaichat.test', PlatformRole::SuperAdmin, 'Escalation'))
        ->toThrow(fn (DomainException $e) => expect($e->errorCode)->toBe('SUPER_ADMIN_ONLY'));

    $engineer = adm_make(PlatformRole::Engineer);
    $this->actingAs($engineer)->post(route('admin.admins.invites.store'), ['email' => 'x@ecomaichat.test', 'role' => 'super_admin', 'reason' => 'Self escalation'])
        ->assertForbidden();
    expect(PlatformAdminInvitation::query()->count())->toBe(0);

    // A deactivated super admin is no longer a super admin.
    $former = adm_make();
    adm_row($former)->forceFill(['deactivated_at' => now()])->save();
    expect(fn () => AdminGuard::assertSuperAdmin($former->refresh()))->toThrow(DomainException::class);
});

it('resends and cancels pending invites', function (): void {
    Mail::fake();
    $me = adm_make();
    [$invitation, $token] = adm_invite($me);
    $oldHash = $invitation->getRawOriginal('token');

    $this->actingAs($me)->post(route('admin.admins.invites.resend', $invitation))->assertRedirect()->assertSessionHas('toast');
    expect($invitation->refresh()->getRawOriginal('token'))->not->toBe($oldHash)
        ->and(adm_audits('admin.admin_invite_resent'))->toBe(1);
    Mail::assertSent(AdminInvitationMail::class, 1);

    $this->delete(route('admin.admins.invites.destroy', $invitation))->assertRedirect();
    expect($invitation->refresh()->status)->toBe(InvitationStatus::Canceled)
        ->and(adm_audits('admin.admin_invite_canceled'))->toBe(1);

    $this->post(route('admin.admins.invites.resend', $invitation))->assertSessionHas('toast.code', 'INVITE_NOT_PENDING');
    Mail::assertSent(AdminInvitationMail::class, 1);
});

it('shows the accept page for each invite state', function (): void {
    $me = adm_make();
    [, $token] = adm_invite($me, 'new@ecomaichat.test', PlatformRole::Billing);
    [$expired, $expiredToken] = adm_invite($me, 'late@ecomaichat.test');
    $expired->forceFill(['expires_at' => now()->subDay()])->save();
    User::factory()->create(['email' => 'existing@ecomaichat.test']);
    [, $existingToken] = adm_invite($me, 'existing@ecomaichat.test');

    $this->get(route('admin-invite.show', $token))->assertOk()
        ->assertInertia(fn (Assert $p) => $p->component('admin-invite/accept')->where('state', 'valid')
            ->where('invitation.email', 'new@ecomaichat.test')->where('invitation.role_label', 'Billing / Finance')
            ->where('invitation.inviter', $me->name)->has('acceptUrl'));

    $this->get(route('admin-invite.show', $expiredToken))->assertInertia(fn (Assert $p) => $p->where('state', 'expired'));
    $this->get(route('admin-invite.show', Str::random(48)))->assertInertia(fn (Assert $p) => $p->where('state', 'invalid')->where('invitation', null));
    $this->get(route('admin-invite.show', $existingToken))->assertInertia(fn (Assert $p) => $p->where('state', 'sign_in'));

    $this->actingAs(User::factory()->create())->get(route('admin-invite.show', $token))
        ->assertInertia(fn (Assert $p) => $p->where('state', 'other_account'));
});

it('accepts an invite as a guest: creates the user, the admin row and signs in', function (): void {
    $me = adm_make();
    [$invitation, $token] = adm_invite($me, 'mehedi@ecomaichat.test', PlatformRole::Support);

    $this->post(route('admin-invite.accept', $token), ['name' => 'Mehedi Hasan', 'password' => 'short', 'password_confirmation' => 'short'])
        ->assertSessionHasErrors('password');

    $this->post(route('admin-invite.accept', $token), [
        'name' => 'Mehedi Hasan',
        'password' => 'a-very-long-password-1',
        'password_confirmation' => 'a-very-long-password-1',
    ])->assertRedirect(route('admin.overview'));

    $user = User::query()->where('email', 'mehedi@ecomaichat.test')->sole();
    expect($user->is_platform_admin)->toBeTrue()
        ->and($user->email_verified_at)->not->toBeNull()
        ->and(adm_row($user)->role)->toBe(PlatformRole::Support)
        ->and(adm_row($user)->created_by)->toBe($me->id)
        ->and($invitation->refresh()->status)->toBe(InvitationStatus::Accepted)
        ->and($invitation->accepted_user_id)->toBe($user->id)
        ->and(adm_audits('admin.admin_invite_accepted'))->toBe(1);
    $this->assertAuthenticatedAs($user);

    // The link cannot be used twice.
    auth()->logout();
    $this->post(route('admin-invite.accept', $token), ['name' => 'X', 'password' => 'a-very-long-password-1', 'password_confirmation' => 'a-very-long-password-1'])
        ->assertSessionHas('toast.code', 'INVITE_INVALID');
});

it('accepts an invite as the signed-in owner of the email and links the existing user', function (): void {
    $me = adm_make();
    $existing = User::factory()->create(['email' => 'farhana@ecomaichat.test']);
    [$invitation, $token] = adm_invite($me, 'Farhana@ecomaichat.test', PlatformRole::Billing);

    // Guests with an existing account must sign in first.
    $this->post(route('admin-invite.accept', $token), ['name' => 'X', 'password' => 'a-very-long-password-1', 'password_confirmation' => 'a-very-long-password-1'])
        ->assertSessionHas('toast.code', 'INVITE_ACCOUNT_EXISTS');

    $this->actingAs($existing)->post(route('admin-invite.accept', $token))->assertRedirect(route('admin.overview'));

    expect($existing->refresh()->is_platform_admin)->toBeTrue()
        ->and($existing->isPlatformAdmin())->toBeTrue()
        ->and(adm_row($existing)->role)->toBe(PlatformRole::Billing)
        ->and($invitation->refresh()->status)->toBe(InvitationStatus::Accepted);
});

it('refuses expired invites and invites for another email', function (): void {
    $me = adm_make();
    [$invitation, $token] = adm_invite($me, 'nusrat@ecomaichat.test');
    $stranger = User::factory()->create();

    $this->actingAs($stranger)->post(route('admin-invite.accept', $token))->assertSessionHas('toast.code', 'INVITE_EMAIL_MISMATCH');
    expect($stranger->refresh()->is_platform_admin)->toBeFalse();

    $invitation->forceFill(['expires_at' => now()->subMinute()])->save();
    $owner = User::factory()->create(['email' => 'nusrat@ecomaichat.test']);
    $this->actingAs($owner)->post(route('admin-invite.accept', $token))->assertSessionHas('toast.code', 'INVITE_EXPIRED');
    expect($owner->refresh()->is_platform_admin)->toBeFalse();
});

it('changes a role with a reason and audits from/to', function (): void {
    $me = adm_make();
    $target = adm_make(PlatformRole::Support);
    $row = adm_row($target);

    $this->actingAs($me)->patch(route('admin.admins.role', $row), ['role' => 'engineer'])->assertSessionHasErrors('reason');

    $this->patch(route('admin.admins.role', $row), ['role' => 'engineer', 'reason' => 'Moved to on-call rota'])
        ->assertRedirect()->assertSessionHas('toast');

    expect($row->refresh()->role)->toBe(PlatformRole::Engineer);
    $audit = CurrentWorkspace::bypass(fn () => AuditLog::query()->where('action', 'admin.admin_role_changed')->sole());
    expect($audit->diff)->toMatchArray(['from' => 'support', 'to' => 'engineer'])
        ->and($audit->reason)->toBe('Moved to on-call rota');

    $this->patch(route('admin.admins.role', $row), ['role' => 'engineer', 'reason' => 'Same again'])->assertSessionHas('toast.code', 'SAME_ROLE');
});

it('never lets you demote or deactivate yourself', function (): void {
    $me = adm_make();
    adm_make(); // a second super admin exists, so only the self rule applies
    $mine = adm_row($me);

    $this->actingAs($me)->patch(route('admin.admins.role', $mine), ['role' => 'support', 'reason' => 'Step down'])
        ->assertSessionHas('toast.code', 'ADMIN_SELF');
    $this->post(route('admin.admins.deactivate', $mine), ['reason' => 'Leaving the company'])
        ->assertSessionHas('toast.code', 'ADMIN_SELF');

    expect($mine->refresh()->role)->toBe(PlatformRole::SuperAdmin)->and($mine->deactivated_at)->toBeNull();
});

it('keeps at least one active super admin', function (): void {
    $only = adm_make();
    config(['admin_permissions.fallback_role' => 'none']);

    expect(fn () => AdminGuard::assertNotLastSuperAdmin(adm_row($only)))
        ->toThrow(fn (DomainException $e) => expect($e->errorCode)->toBe('LAST_SUPER_ADMIN'));

    // With a second active super admin the first one may be demoted.
    $second = adm_make();
    AdminGuard::assertNotLastSuperAdmin(adm_row($only));

    // A deactivated second super admin does not count.
    adm_row($second)->forceFill(['deactivated_at' => now()])->save();
    expect(fn () => AdminGuard::assertNotLastSuperAdmin(adm_row($only)))->toThrow(DomainException::class);

    // Two active supers: A demotes B, then B (now Support) can no longer act.
    $b = adm_make();
    $this->actingAs($only)->patch(route('admin.admins.role', adm_row($b)), ['role' => 'support', 'reason' => 'Least privilege'])->assertRedirect();
    expect(adm_row($b)->role)->toBe(PlatformRole::Support)
        ->and(fn () => AdminGuard::assertSuperAdmin($b->refresh()))->toThrow(DomainException::class);
});

it('deactivates an admin: access is revoked and sessions are deleted', function (): void {
    $me = adm_make();
    $target = adm_make(PlatformRole::Engineer);
    $row = adm_row($target);
    adm_session($target, 'sess-engineer-1');
    adm_session($target, 'sess-engineer-2');
    adm_session($me, 'sess-mine');
    $target->createToken('mobile');

    $this->actingAs($me)->post(route('admin.admins.deactivate', $row), [])->assertSessionHasErrors('reason');

    $this->post(route('admin.admins.deactivate', $row), ['reason' => 'Contract ended'])->assertRedirect()->assertSessionHas('toast');

    $row->refresh();
    expect($row->deactivated_at)->not->toBeNull()
        ->and($row->deactivated_reason)->toBe('Contract ended')
        ->and($row->deactivated_by)->toBe($me->id)
        ->and(DB::table('sessions')->where('user_id', $target->id)->count())->toBe(0)
        ->and(DB::table('sessions')->where('user_id', $me->id)->count())->toBe(1)
        ->and($target->tokens()->count())->toBe(0)
        ->and(User::query()->find($target->id)->isPlatformAdmin())->toBeFalse()
        ->and(adm_audits('admin.admin_deactivated'))->toBe(1);

    $this->post(route('admin.admins.deactivate', $row), ['reason' => 'Contract ended'])->assertSessionHas('toast.code', 'ALREADY_DEACTIVATED');

    $this->actingAs(User::query()->find($target->id))->get(route('admin.overview'))->assertForbidden();
});

it('reactivates a deactivated admin with a reason', function (): void {
    $me = adm_make();
    $target = adm_make(PlatformRole::Auditor);
    $row = adm_row($target);
    $row->forceFill(['deactivated_at' => now(), 'deactivated_reason' => 'Audit finished'])->save();

    $this->actingAs($me)->post(route('admin.admins.reactivate', $row), ['reason' => 'Q1 audit starts'])->assertRedirect();

    expect($row->refresh()->deactivated_at)->toBeNull()
        ->and($row->role)->toBe(PlatformRole::Auditor)
        ->and(User::query()->find($target->id)->isPlatformAdmin())->toBeTrue()
        ->and(adm_audits('admin.admin_reactivated'))->toBe(1);

    $this->post(route('admin.admins.reactivate', $row), ['reason' => 'Again please'])->assertSessionHas('toast.code', 'NOT_DEACTIVATED');
});

it('revokes all sessions of an admin', function (): void {
    $me = adm_make();
    $target = adm_make(PlatformRole::Support);
    adm_session($target, 'sess-a');
    adm_session($target, 'sess-b');
    $other = User::factory()->create();
    adm_session($other, 'sess-other');
    $remember = $target->remember_token;

    $this->actingAs($me)->delete(route('admin.admins.sessions.destroy', adm_row($target)))
        ->assertRedirect()->assertSessionHas('toast');

    expect(DB::table('sessions')->where('user_id', $target->id)->count())->toBe(0)
        ->and(DB::table('sessions')->where('user_id', $other->id)->count())->toBe(1)
        ->and($target->refresh()->remember_token)->not->toBe($remember)
        ->and(adm_row($target)->deactivated_at)->toBeNull();

    $audit = CurrentWorkspace::bypass(fn () => AuditLog::query()->where('action', 'admin.admin_sessions_revoked')->sole());
    expect($audit->diff['sessions'])->toBe(2);
});

it('respects deactivation in User::isPlatformAdmin()', function (): void {
    $admin = adm_make();
    expect($admin->isPlatformAdmin())->toBeTrue();

    adm_row($admin)->forceFill(['deactivated_at' => now()])->save();
    expect($admin->refresh()->isPlatformAdmin())->toBeFalse();

    // Legacy flag-only admins (no role row) keep access.
    expect(User::factory()->platformAdmin()->create()->isPlatformAdmin())->toBeTrue()
        ->and(User::factory()->create()->isPlatformAdmin())->toBeFalse();
});
