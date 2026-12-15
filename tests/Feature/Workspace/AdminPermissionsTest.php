<?php

declare(strict_types=1);

use App\Enums\PlatformRole;
use App\Http\Controllers\Web\Workspace\Admin\ComingSoonController;
use App\Models\FeatureFlag;
use App\Models\ImpersonationSession;
use App\Models\PlatformAdmin;
use App\Models\User;
use App\Models\Workspace;
use App\Support\Platform\AdminAccess;
use Illuminate\Routing\Route as RoutingRoute;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Route;
use Inertia\Testing\AssertableInertia as Assert;

function roles_admin(?PlatformRole $role = PlatformRole::SuperAdmin): User
{
    $user = User::factory()->platformAdmin()->create();

    if ($role !== null) {
        PlatformAdmin::query()->create(['user_id' => $user->id, 'role' => $role]);
    }

    return $user;
}

/** GET route per module (view level). */
function roles_view_url(string $module): string
{
    return match ($module) {
        'overview' => route('admin.overview'),
        'tenants' => route('admin.tenants.index'),
        'impersonation' => route('admin.impersonation.index'),
        'channels' => route('admin.channels.index'),
        'webhooks' => route('admin.webhooks.index'),
        'delivery' => route('admin.delivery.index'),
        'usage' => route('admin.ai-cost.index'),
        'flags' => route('admin.flags.index'),
        'audit' => route('admin.audit.index'),
    };
}

/** Mutating route per module (edit level); sent with an empty body, so an allowed call fails validation instead. */
function roles_edit_request(string $module): array
{
    $ws = Workspace::factory()->create();

    return match ($module) {
        'tenants' => ['post', route('admin.tenants.suspend', $ws)],
        'impersonation' => ['post', route('admin.impersonation.start', $ws)],
        'webhooks' => ['post', route('admin.webhooks.batch')],
        'delivery' => ['post', route('admin.delivery.retry')],
        'flags' => ['post', route('admin.flags.store')],
    };
}

it('defines the 21 Figma modules and a row for every platform role', function (): void {
    expect(AdminAccess::modules())->toHaveCount(21);

    foreach (PlatformRole::cases() as $role) {
        expect(config('admin_permissions.matrix'))->toHaveKey($role->value)
            ->and(config('admin_permissions.roles'))->toHaveKey($role->value);

        $row = config('admin_permissions.matrix.'.$role->value);
        if (is_array($row)) {
            expect(array_diff(array_keys($row), array_keys(AdminAccess::modules())))->toBe([])
                ->and(array_diff(array_values($row), AdminAccess::levels()))->toBe([]);
        }
    }
});

it('maps every admin route name to a module', function (): void {
    $unmapped = collect(Route::getRoutes()->getRoutes())
        ->filter(fn (RoutingRoute $r): bool => str_starts_with((string) $r->getName(), 'admin.') && $r->getName() !== 'admin.coming-soon')
        ->reject(fn (RoutingRoute $r): bool => AdminAccess::moduleForRoute($r) !== null)
        ->map(fn (RoutingRoute $r): string => (string) $r->getName())
        ->values()->all();

    expect($unmapped)->toBe([]);
});

it('maps route-name prefixes with the longest match', function (string $name, string $module): void {
    $route = new RoutingRoute(['GET'], '/x', fn () => null);
    $route->name($name);

    expect(AdminAccess::moduleForRoute($route))->toBe($module);
})->with([
    ['admin.overview', 'overview'],
    ['admin.ai-cost.index', 'usage'],
    ['admin.whatsapp.index', 'channels'],
    ['admin.billing.index', 'subscriptions'],
    ['admin.billing.plans.update', 'plans'],
    ['admin.billing.payments.mark-paid', 'payments'],
    ['admin.billing.credits.store', 'credits'],
    ['admin.evals.index', 'ai_review'],
    ['admin.delivery.retry', 'delivery'],
]);

it('enforces the matrix on view routes', function (PlatformRole $role, string $module, bool $allowed): void {
    $this->actingAs(roles_admin($role));

    $response = $this->get(roles_view_url($module));

    $allowed ? $response->assertOk() : $response->assertForbidden();
})->with([
    'support views tenants' => [PlatformRole::Support, 'tenants', true],
    'support views delivery' => [PlatformRole::Support, 'delivery', true],
    'support cannot view audit' => [PlatformRole::Support, 'audit', false],
    'support cannot view flags' => [PlatformRole::Support, 'flags', false],
    'billing views usage' => [PlatformRole::Billing, 'usage', true],
    'billing cannot view webhooks' => [PlatformRole::Billing, 'webhooks', false],
    'ai reviewer views usage' => [PlatformRole::AiReviewer, 'usage', true],
    'ai reviewer cannot view tenants' => [PlatformRole::AiReviewer, 'tenants', false],
    'content manager views overview' => [PlatformRole::ContentManager, 'overview', true],
    'content manager cannot view channels' => [PlatformRole::ContentManager, 'channels', false],
    'engineer views webhooks' => [PlatformRole::Engineer, 'webhooks', true],
    'engineer views tenants' => [PlatformRole::Engineer, 'tenants', true],
    'engineer cannot view audit' => [PlatformRole::Engineer, 'audit', false],
    'engineer cannot view impersonation' => [PlatformRole::Engineer, 'impersonation', false],
    'auditor views audit' => [PlatformRole::Auditor, 'audit', true],
    'auditor cannot view tenants' => [PlatformRole::Auditor, 'tenants', false],
    'auditor cannot view usage' => [PlatformRole::Auditor, 'usage', false],
]);

it('enforces the matrix on edit routes', function (PlatformRole $role, string $module, bool $allowed): void {
    $this->actingAs(roles_admin($role));
    [$method, $url] = roles_edit_request($module);

    $response = $this->{$method}($url, []);

    $allowed ? expect($response->status())->not->toBe(403) : $response->assertForbidden();
})->with([
    'support cannot suspend tenants' => [PlatformRole::Support, 'tenants', false],
    'support starts impersonation' => [PlatformRole::Support, 'impersonation', true],
    'support retries delivery' => [PlatformRole::Support, 'delivery', true],
    'support cannot replay webhooks' => [PlatformRole::Support, 'webhooks', false],
    'support cannot change flags' => [PlatformRole::Support, 'flags', false],
    'billing cannot suspend tenants' => [PlatformRole::Billing, 'tenants', false],
    'engineer replays webhooks' => [PlatformRole::Engineer, 'webhooks', true],
    'engineer edits flags' => [PlatformRole::Engineer, 'flags', true],
    'engineer cannot suspend tenants' => [PlatformRole::Engineer, 'tenants', false],
    'engineer cannot impersonate' => [PlatformRole::Engineer, 'impersonation', false],
    'auditor cannot retry delivery' => [PlatformRole::Auditor, 'delivery', false],
    'ai reviewer cannot change flags' => [PlatformRole::AiReviewer, 'flags', false],
    'content manager cannot replay webhooks' => [PlatformRole::ContentManager, 'webhooks', false],
    'super admin suspends tenants' => [PlatformRole::SuperAdmin, 'tenants', true],
    'super admin changes flags' => [PlatformRole::SuperAdmin, 'flags', true],
]);

it('renders the permission denied page when an auditor opens tenants', function (): void {
    $this->actingAs(roles_admin(PlatformRole::Auditor));

    $this->get(route('admin.tenants.index'))
        ->assertForbidden()
        ->assertInertia(fn (Assert $p) => $p->component('admin/forbidden')
            ->where('module', 'tenants')
            ->where('module_label', 'Tenants & detail')
            ->where('level', 'view')
            ->where('role', 'auditor')
            ->where('role_label', 'Auditor')
            ->where('allowed_roles', ['Super Admin', 'Support', 'Billing', 'Engineer'])
            ->where('accessible', fn ($items) => collect($items)->pluck('module')->sort()->values()->all() === ['audit', 'compliance', 'overview'])
            ->where('admin_access.role', 'auditor')
            ->where('admin_access.modules.tenants', 'none')
            ->has('counters'));

    $this->get(route('admin.tenants.show', Workspace::factory()->create()))->assertForbidden();
    $this->get(route('admin.audit.index'))->assertOk();
});

it('blocks support from changing flags for every client type', function (): void {
    $this->actingAs(roles_admin(PlatformRole::Support));
    $flag = FeatureFlag::query()->create(['key' => 'inbox.bulk_reply', 'description' => 'Bulk reply', 'enabled' => false, 'rollout_percent' => 0]);

    $this->patch(route('admin.flags.update', $flag), ['enabled' => true, 'reason' => 'Try'])->assertForbidden();
    $this->patchJson(route('admin.flags.update', $flag), ['enabled' => true])
        ->assertForbidden()->assertJsonPath('code', 'ADMIN_PERMISSION_DENIED');
    $this->from(route('admin.overview'))
        ->patch(route('admin.flags.update', $flag), ['enabled' => true], ['X-Inertia' => 'true'])
        ->assertRedirect(route('admin.overview'))
        ->assertSessionHas('toast.code', 'ADMIN_PERMISSION_DENIED');

    expect($flag->refresh()->enabled)->toBeFalse();
});

it('lets engineers edit non-pricing flags only', function (): void {
    $this->actingAs(roles_admin(PlatformRole::Engineer));
    $ops = FeatureFlag::query()->create(['key' => 'inbox.bulk_reply', 'enabled' => false, 'rollout_percent' => 0]);
    $pricing = FeatureFlag::query()->create(['key' => 'billing.launch_discount', 'enabled' => false, 'rollout_percent' => 0]);

    $this->patch(route('admin.flags.update', $ops), ['enabled' => true, 'reason' => 'Rollout'])->assertRedirect();
    $this->patch(route('admin.flags.update', $pricing), ['enabled' => true, 'reason' => 'Promo'])->assertForbidden();
    $this->post(route('admin.flags.store'), ['key' => 'pricing.new_tier', 'enabled' => true])->assertForbidden();

    expect($ops->refresh()->enabled)->toBeTrue()->and($pricing->refresh()->enabled)->toBeFalse();

    $this->actingAs(roles_admin())->patch(route('admin.flags.update', $pricing), ['enabled' => true, 'reason' => 'Promo'])->assertRedirect();
    expect($pricing->refresh()->enabled)->toBeTrue();
});

it('lets a super admin open every admin page', function (): void {
    $this->actingAs(roles_admin());

    foreach (['overview', 'tenants', 'impersonation', 'channels', 'webhooks', 'delivery', 'usage', 'flags', 'audit'] as $module) {
        $this->get(roles_view_url($module))->assertOk();
    }

    foreach (array_keys(config('admin_permissions.coming_soon')) as $slug) {
        if (Route::has('admin.coming-soon') && array_key_exists($slug, ComingSoonController::MODULES)) {
            expect($this->get(route('admin.coming-soon', ['module' => $slug]))->status())->not->toBe(403);
        }
    }

    $this->get(route('admin.overview'))->assertInertia(fn (Assert $p) => $p
        ->where('admin_access.role', 'super_admin')
        ->where('admin_access.modules', fn ($m) => collect($m)->every(fn (string $l) => $l === 'approve')));
});

it('still forbids the admin console to non-admins', function (): void {
    $this->actingAsMember();

    $this->get(route('admin.overview'))->assertForbidden();
    $this->post(route('admin.flags.store'), ['key' => 'x.y'])->assertForbidden();
});

it('guards coming-soon and future module pages by their module', function (): void {
    $this->actingAs(roles_admin(PlatformRole::Auditor));

    $this->get('/admin/tickets')->assertForbidden();
    $this->get('/admin/announcements')->assertForbidden();
    expect($this->get('/admin/compliance')->status())->not->toBe(403);
});

it('exposes Gate abilities and approve checks', function (): void {
    $support = roles_admin(PlatformRole::Support);
    $super = roles_admin();

    expect(Gate::forUser($support)->allows('admin', ['tenants', 'view']))->toBeTrue()
        ->and(Gate::forUser($support)->allows('admin', ['tenants', 'edit']))->toBeFalse()
        ->and(Gate::forUser($support)->allows('admin', ['impersonation', 'edit']))->toBeTrue()
        ->and(Gate::forUser($support)->allows('admin-approve', 'impersonation'))->toBeFalse()
        ->and(Gate::forUser($super)->allows('admin-approve', 'impersonation'))->toBeTrue()
        ->and(AdminAccess::can(User::factory()->create(), 'overview'))->toBeFalse()
        ->and(AdminAccess::rolesWith('audit'))->toBe([PlatformRole::SuperAdmin, PlatformRole::Auditor]);
});

it('uses approve on impersonation for write sessions and ending other sessions', function (): void {
    $ws = Workspace::factory()->create();
    $other = roles_admin(PlatformRole::Support);
    $session = ImpersonationSession::query()->create([
        'admin_user_id' => $other->id, 'workspace_id' => $ws->id, 'mode' => 'read_only',
        'reason' => 'Checking channel setup', 'started_at' => now(), 'expires_at' => now()->addMinutes(30),
    ]);

    $this->actingAs(roles_admin(PlatformRole::Support));
    $this->postJson(route('admin.impersonation.start', $ws), ['reason' => 'Owner says replies stopped', 'mode' => 'write'])
        ->assertForbidden()->assertJsonPath('code', 'IMPERSONATION_WRITE_FORBIDDEN');
    $this->post(route('admin.impersonation.end', $session))->assertForbidden();

    $this->actingAs(roles_admin())->post(route('admin.impersonation.end', $session))->assertRedirect();
    expect($session->refresh()->ended_at)->not->toBeNull();
});

it('falls back to the configured role for platform admins without a role row', function (): void {
    $legacy = roles_admin(null);

    $this->actingAs($legacy)->get(route('admin.audit.index'))->assertOk();

    config(['admin_permissions.fallback_role' => 'none']);
    $this->actingAs($legacy->fresh())->get(route('admin.overview'))->assertForbidden();
});
