<?php

declare(strict_types=1);

use App\Enums\PlatformRole;
use App\Models\AuditLog;
use App\Models\PlatformAdmin;
use App\Models\User;
use App\Models\Workspace;
use App\Support\Platform\AdminSecurity;
use App\Support\Tenancy\CurrentWorkspace;
use Inertia\Testing\AssertableInertia as Assert;
use Laravel\Fortify\Events\TwoFactorAuthenticationConfirmed;
use PragmaRX\Google2FA\Google2FA;

/** Admin console access security (spec §6.1): EnsureAdminSecurity. */
function security_admin(bool $twoFactor = true): User
{
    $factory = User::factory()->platformAdmin();
    $user = ($twoFactor ? $factory : $factory->withoutTwoFactor())->create();
    PlatformAdmin::query()->create(['user_id' => $user->id, 'role' => PlatformRole::SuperAdmin]);

    return $user;
}

function security_audits(string $action): int
{
    return CurrentWorkspace::bypass(fn () => AuditLog::query()->where('action', $action)->count());
}

beforeEach(function (): void {
    config(['admin.require_2fa' => true, 'admin.session_hours' => 8, 'admin.ip_allowlist' => []]);
});

it('still forbids the admin console to non-admins', function (): void {
    $this->actingAsMember();

    $this->get('/admin')->assertForbidden();
});

it('gives factory platform admins confirmed 2FA, but not regular users', function (): void {
    expect(User::factory()->platformAdmin()->create()->hasEnabledTwoFactorAuthentication())->toBeTrue()
        ->and(User::factory()->create(['is_platform_admin' => true])->hasEnabledTwoFactorAuthentication())->toBeTrue()
        ->and(User::factory()->create()->hasEnabledTwoFactorAuthentication())->toBeFalse()
        ->and(User::factory()->platformAdmin()->withoutTwoFactor()->create()->hasEnabledTwoFactorAuthentication())->toBeFalse();
});

it('lets an admin with 2FA in and shares the environment and session end with the top bar', function (): void {
    $this->freezeTime();
    $this->actingAs(security_admin());

    $this->get(route('admin.overview'))->assertOk()->assertInertia(fn (Assert $p) => $p->component('admin/overview')
        ->where('admin_security.environment', 'local')
        ->where('admin_security.two_factor', true)
        ->where('admin_security.session_ends_at', now()->addHours(8)->toIso8601String()));

    // The 8 hours count from the first admin page, not from each request.
    $this->travel(2)->hours();
    $this->get(route('admin.tenants.index'))->assertOk()
        ->assertInertia(fn (Assert $p) => $p->where('admin_security.session_ends_at', now()->addHours(6)->toIso8601String()));
});

it('maps APP_ENV to the environment badge', function (string $env, string $badge): void {
    config(['app.env' => $env]);

    expect(AdminSecurity::environment())->toBe($badge);
})->with([
    ['production', 'production'],
    ['staging', 'staging'],
    ['local', 'local'],
    ['testing', 'local'],
]);

it('blocks every admin page for an admin without 2FA and points to 2FA setup', function (): void {
    $admin = security_admin(twoFactor: false);
    $this->actingAs($admin);

    foreach (['/admin', '/admin/tenants', '/admin/audit'] as $url) {
        $this->get($url)->assertForbidden()->assertInertia(fn (Assert $p) => $p->component('admin/access/two-factor-required')
            ->where('email', $admin->email)
            ->missing('admin_security'));
    }

    $ws = Workspace::factory()->create();
    $this->post(route('admin.tenants.suspend', $ws), ['reason' => 'Spam reports'])->assertForbidden();

    // Once 2FA is confirmed (Fortify fires TwoFactorAuthenticationConfirmed), the console opens.
    $admin->forceFill([
        'two_factor_secret' => encrypt((new Google2FA)->generateSecretKey()),
        'two_factor_confirmed_at' => now(),
    ])->save();
    event(new TwoFactorAuthenticationConfirmed($admin));

    $this->get('/admin')->assertOk();
});

it('allows an admin without 2FA only when 2FA is switched off (local bypass)', function (): void {
    config(['admin.require_2fa' => false]);
    $this->actingAs(security_admin(twoFactor: false));

    $this->get('/admin')->assertOk()->assertInertia(fn (Assert $p) => $p->where('admin_security.two_factor', false));
});

it('sends an admin whose login skipped the 2FA challenge through it, then back to the page', function (): void {
    $secret = (new Google2FA)->generateSecretKey();
    $admin = security_admin();
    $admin->forceFill(['two_factor_secret' => encrypt($secret)])->save();

    $this->actingAs($admin);
    session()->forget(AdminSecurity::TWO_FACTOR_KEY); // e.g. a "remember me" cookie login

    $this->get('/admin/tenants')->assertRedirect(route('two-factor.login'));
    $this->assertGuest();
    expect(session('login.id'))->toBe($admin->id)
        ->and(session('url.intended'))->toEndWith('/admin/tenants');

    $this->post(route('two-factor.login.store'), ['code' => (new Google2FA)->getCurrentOtp($secret)])
        ->assertRedirect('/admin/tenants');
    $this->assertAuthenticatedAs($admin);

    $this->get('/admin/tenants')->assertOk();
});

it('expires the admin session after 8 hours and signs the admin out', function (): void {
    $this->actingAs(security_admin());

    $this->get('/admin')->assertOk();

    $this->travel(7)->hours();
    $this->get('/admin')->assertOk();

    $this->travel(61)->minutes();
    $this->get('/admin/tenants')->assertUnauthorized()->assertInertia(fn (Assert $p) => $p
        ->component('admin/access/session-expired')
        ->where('session_hours', 8));

    $this->assertGuest();
    expect(security_audits('admin.session_expired'))->toBe(1);
});

it('uses the configured admin session length', function (): void {
    config(['admin.session_hours' => 1]);
    $this->actingAs(security_admin());

    $this->get('/admin')->assertOk();
    $this->travel(61)->minutes();

    $this->get('/admin')->assertUnauthorized()->assertInertia(fn (Assert $p) => $p->component('admin/access/session-expired'));
});

it('blocks IPs outside the allowlist and audits the attempt', function (): void {
    config(['admin.ip_allowlist' => ['103.112.54.18', '10.8.0.0/16']]);
    $this->actingAs(security_admin());

    $this->withServerVariables(['REMOTE_ADDR' => '182.48.77.210'])
        ->get('/admin')
        ->assertForbidden()
        ->assertInertia(fn (Assert $p) => $p->component('admin/access/ip-not-allowed')
            ->where('ip', '182.48.77.210')
            ->has('request_id')
            ->has('time'));

    expect(security_audits('admin.access_ip_blocked'))->toBe(1);

    // Blocked before the 2FA check: even an admin without 2FA sees the network page.
    $this->actingAs(security_admin(twoFactor: false));
    $this->withServerVariables(['REMOTE_ADDR' => '182.48.77.210'])->get('/admin/tenants')
        ->assertForbidden()->assertInertia(fn (Assert $p) => $p->component('admin/access/ip-not-allowed'));
});

it('allows allowlisted IPs and CIDR ranges', function (string $ip): void {
    config(['admin.ip_allowlist' => ['103.112.54.18', '10.8.0.0/16', '2001:db8::/32']]);
    $this->actingAs(security_admin());

    $this->withServerVariables(['REMOTE_ADDR' => $ip])->get('/admin')->assertOk();
})->with(['103.112.54.18', '10.8.3.44', '2001:db8::1']);

it('treats an empty allowlist as allow-all and reads a comma-separated list', function (): void {
    config(['admin.ip_allowlist' => []]);
    expect(AdminSecurity::ipAllowed('198.51.100.7'))->toBeTrue();

    config(['admin.ip_allowlist' => ' 10.0.0.0/8 , 192.168.1.5 ']);
    expect(AdminSecurity::ipAllowed('10.1.2.3'))->toBeTrue()
        ->and(AdminSecurity::ipAllowed('192.168.1.5'))->toBeTrue()
        ->and(AdminSecurity::ipAllowed('192.168.1.6'))->toBeFalse()
        ->and(AdminSecurity::ipAllowed(null))->toBeFalse();
});

it('tells the operator that 2FA is set up at first sign-in when creating an admin', function (): void {
    User::factory()->create(['email' => 'ops@ecomaichat.test']);

    $this->artisan('app:create-admin', ['email' => 'ops@ecomaichat.test'])
        ->expectsOutputToContain('Two-factor authentication is mandatory')
        ->assertSuccessful();
});
