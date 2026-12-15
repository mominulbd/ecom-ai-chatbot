<?php

declare(strict_types=1);

use App\Enums\ChannelStatus;
use App\Enums\PlatformRole;
use App\Http\Controllers\Web\Workspace\Admin\ComingSoonController;
use App\Models\Channel;
use App\Models\PlatformAdmin;
use App\Models\PlatformIncident;
use App\Models\User;
use App\Models\Workspace;
use App\Services\Platform\Incident;
use App\Services\Platform\SystemHealth;
use App\Support\Platform\AdminAccess;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Http\Request;
use Illuminate\Routing\Route as RoutingRoute;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Route;
use Inertia\Testing\AssertableInertia as Assert;

/*
| Admin console integration (10th agent): routes, permission coverage, sidebar data, overview widgets,
| tenant incident banner and the shared admin props.
*/

function integ_admin(PlatformRole $role = PlatformRole::SuperAdmin): User
{
    $user = User::factory()->platformAdmin()->create();
    PlatformAdmin::query()->create(['user_id' => $user->id, 'role' => $role]);

    return $user;
}

beforeEach(function (): void {
    Http::fake(['*' => Http::response('', 200)]);
    config(['inertia.ssr.enabled' => false]);
    SystemHealth::flush();
    Incident::flush();
});

it('maps every admin.* route to a permission module', function (): void {
    $alwaysAllowed = (array) config('admin_permissions.always_allowed', []);
    $modules = array_keys(AdminAccess::modules());
    $unmapped = [];

    /** @var RoutingRoute $route */
    foreach (Route::getRoutes()->getRoutes() as $route) {
        $name = (string) $route->getName();
        if (! str_starts_with($name, 'admin.') || in_array($name, $alwaysAllowed, true)) {
            continue;
        }

        if ($name === 'admin.coming-soon') {
            foreach (array_keys(ComingSoonController::MODULES) as $module) {
                $route->bind(Request::create("/admin/{$module}"));
                $resolved = AdminAccess::moduleForRoute($route);
                if ($resolved === null || ! in_array($resolved, $modules, true)) {
                    $unmapped[] = "admin.coming-soon:{$module}";
                }
            }

            continue;
        }

        $resolved = AdminAccess::moduleForRoute($route);
        if ($resolved === null || ! in_array($resolved, $modules, true)) {
            $unmapped[] = $name;
        }
    }

    expect($unmapped)->toBe([]);
});

it('has no duplicate admin route names or method+uri pairs', function (): void {
    $names = [];
    $uris = [];

    foreach (Route::getRoutes()->getRoutes() as $route) {
        if (! str_starts_with($route->uri(), 'admin')) {
            continue;
        }
        if ($route->getName()) {
            $names[] = $route->getName();
        }
        foreach ($route->methods() as $method) {
            $uris[] = $method.' '.$route->uri();
        }
    }

    expect(array_keys(array_filter(array_count_values($names), fn (int $n): bool => $n > 1)))->toBe([])
        ->and(array_keys(array_filter(array_count_values($uris), fn (int $n): bool => $n > 1)))->toBe([]);
});

it('keeps only unbuilt modules on the coming-soon page and serves the built ones', function (): void {
    expect(array_keys(ComingSoonController::MODULES))->toEqualCanonicalizing(['tickets', 'ai-quality', 'announcements', 'tutorials', 'credits']);

    $this->actingAs(integ_admin());

    foreach (['tickets', 'ai-quality', 'announcements', 'tutorials', 'credits'] as $module) {
        $this->get("/admin/{$module}")->assertOk()->assertInertia(fn (Assert $p) => $p->component('admin/coming-soon'));
    }

    foreach ([
        '/admin/admins' => 'admin/admins/index',
        '/admin/whatsapp' => 'admin/whatsapp/index',
        '/admin/compliance' => 'admin/compliance/index',
        '/admin/system' => 'admin/system/index',
        '/admin/settings' => 'admin/settings/index',
        '/admin/evals' => 'admin/evals/index',
    ] as $url => $component) {
        $this->get($url)->assertOk()->assertInertia(fn (Assert $p) => $p->component($component));
    }
});

it('loads the admin invite routes outside /admin', function (): void {
    expect(Route::has('admin-invite.show'))->toBeTrue()
        ->and(Route::has('admin-invite.accept'))->toBeTrue()
        ->and(route('admin-invite.show', ['token' => str_repeat('a', 40)], false))->toBe('/admin-invite/'.str_repeat('a', 40));

    // Unknown token: the accept page renders its "invalid" state for a guest instead of 404/403.
    $this->get('/admin-invite/'.str_repeat('b', 40))->assertOk();
});

it('shares admin_access and sidebar counters on admin pages, also on billing pages', function (): void {
    $this->actingAs(integ_admin(PlatformRole::Support));

    $this->get('/admin')->assertOk()->assertInertia(fn (Assert $p) => $p
        ->where('admin_access.role', 'support')
        ->where('admin_access.modules.admins', 'none')
        ->has('counters.admin_channels')
        ->has('counters.admin_whatsapp')
        ->has('counters.admin_compliance'));

    $this->actingAs(integ_admin(PlatformRole::Billing));
    $this->get('/admin/billing')->assertOk()->assertInertia(fn (Assert $p) => $p
        ->component('admin/billing/index')
        ->where('admin_access.role', 'billing'));
});

it('shows WhatsApp slots, channel disconnects, the incident and a deferred system status on the overview', function (): void {
    $admin = integ_admin();
    $this->actingAs($admin);

    $ws = Workspace::factory()->create();
    CurrentWorkspace::runAs($ws, function () use ($ws): void {
        Channel::factory()->for($ws)->create(['status' => ChannelStatus::NeedsReauth, 'last_error_at' => now()->subHours(2)]);
        Channel::factory()->for($ws)->create(['status' => ChannelStatus::Error, 'last_error_at' => now()->subHours(30)]);
        Channel::factory()->for($ws)->create(['status' => ChannelStatus::Active, 'disconnected_at' => now()->subHours(3)]);
    });

    DB::table('whatsapp_onboardings')->insert([
        'id' => (string) str()->uuid(), 'workspace_id' => $ws->id, 'completed_at' => now()->subDays(2),
        'created_at' => now(), 'updated_at' => now(),
    ]);

    PlatformIncident::query()->create([
        'number' => 142, 'title' => 'Meta Graph API degraded', 'message_en' => 'Messenger sends are slow.',
        'message_bn' => 'মেসেঞ্জার ধীর।', 'severity' => 'major', 'status' => 'active', 'show_banner' => true,
        'started_at' => now()->subMinutes(20),
    ]);
    Incident::flush();

    $this->get('/admin')->assertOk()->assertInertia(fn (Assert $p) => $p
        ->component('admin/overview')
        ->where('channel_disconnects.last_24h', 2)
        ->where('channel_disconnects.prev_24h', 1)
        ->where('whatsapp_slots.used', 1)
        ->where('whatsapp_slots.cap', 10)
        ->where('whatsapp_slots.free', 9)
        ->where('whatsapp_slots.waitlist', 0)
        ->where('incident.code', 'INC-0142')
        ->where('incident.severity', 'major')
        ->missing('system_health')
        ->loadDeferredProps(fn (Assert $reload) => $reload
            ->has('system_health.overall')
            ->has('system_health.services')));
});

it('shares the active incident banner with tenant pages only', function (): void {
    [$owner] = $this->actingAsMember();

    $this->get('/dashboard')->assertOk()->assertInertia(fn (Assert $p) => $p->where('platform_incident', null));

    PlatformIncident::query()->create([
        'number' => 7, 'title' => 'Messenger delays', 'message_en' => 'Replies may be delayed.',
        'message_bn' => 'উত্তর দেরি হতে পারে।', 'severity' => 'minor', 'status' => 'active', 'show_banner' => true,
        'started_at' => now()->subMinutes(5),
    ]);
    Incident::flush();

    $owner->forceFill(['locale' => 'bn'])->save();
    $this->get('/dashboard')->assertOk()->assertInertia(fn (Assert $p) => $p
        ->where('platform_incident.code', 'INC-0007')
        ->where('platform_incident.severity', 'minor')
        ->where('platform_incident.message_en', 'Replies may be delayed.'));

    // Banner off: nothing shared.
    PlatformIncident::query()->update(['show_banner' => false]);
    Incident::flush();
    $this->get('/dashboard')->assertOk()->assertInertia(fn (Assert $p) => $p->where('platform_incident', null));
});

it('forbids the overview and integration pages to non-admins', function (): void {
    $this->actingAsMember();

    foreach (['/admin', '/admin/admins', '/admin/whatsapp', '/admin/compliance', '/admin/system', '/admin/settings', '/admin/evals', '/admin/credits'] as $url) {
        $this->get($url)->assertForbidden();
    }
});

it('stamps last_login_at on a web login', function (): void {
    $user = User::factory()->create(['password' => 'secret-password-123', 'last_login_at' => null]);

    $this->post('/login', ['email' => $user->email, 'password' => 'secret-password-123']);

    expect($user->fresh()->last_login_at)->not->toBeNull();
});
