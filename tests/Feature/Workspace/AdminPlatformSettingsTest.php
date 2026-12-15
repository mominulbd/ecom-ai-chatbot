<?php

declare(strict_types=1);

use App\Actions\Workspace\Admin\Settings\UpdatePlatformSettings;
use App\Enums\PlatformRole;
use App\Exceptions\DomainException;
use App\Models\AuditLog;
use App\Models\PlatformAdmin;
use App\Models\User;
use App\Services\Ai\AiUsage;
use App\Services\Ai\CostEstimator;
use App\Services\Workspace\AdminStats;
use App\Support\Platform\LlmPriceTable;
use App\Support\Platform\PlatformSetting;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Testing\AssertableInertia as Assert;

function settings_admin(PlatformRole $role = PlatformRole::SuperAdmin): User
{
    $user = User::factory()->platformAdmin()->create();
    PlatformAdmin::query()->create(['user_id' => $user->id, 'role' => $role]);

    return $user;
}

it('returns the given default while nothing is stored', function (): void {
    expect(PlatformSetting::get('fx.bdt_per_usd', AdminStats::BDT_PER_USD))->toBe(122.0)
        ->and(PlatformSetting::value('fx.bdt_per_usd'))->toBe(AdminStats::BDT_PER_USD)
        ->and(PlatformSetting::value('whatsapp.onboarding_cap'))->toBe(10)
        ->and(PlatformSetting::value('vat.rate_percent'))->toBe(15.0)
        ->and(PlatformSetting::value('invoice.seller_bin'))->toBe(config('billing.seller.bin'))
        ->and(PlatformSetting::get('unknown.key', 'fallback'))->toBe('fallback');

    $haiku = collect(PlatformSetting::value('llm.prices'))->firstWhere('model', 'claude-haiku-5-5');
    expect($haiku)->toMatchArray(['provider' => 'anthropic', 'input' => 0.1, 'output' => 0.5, 'cached_input' => 0.01]);
});

it('saves a setting with history and an audit entry', function (): void {
    $admin = settings_admin();

    expect(PlatformSetting::set('fx.bdt_per_usd', '123.5', $admin, 'Bangladesh Bank rate 15 Dec'))->toBeTrue()
        ->and(PlatformSetting::get('fx.bdt_per_usd', 1.0))->toBe(123.5);

    $change = DB::table('platform_setting_changes')->where('key', 'fx.bdt_per_usd')->first();
    expect(json_decode($change->before, true))->toEqual(122.0)
        ->and(json_decode($change->after, true))->toEqual(123.5)
        ->and($change->reason)->toBe('Bangladesh Bank rate 15 Dec')
        ->and($change->changed_by)->toBe($admin->id);

    $audit = CurrentWorkspace::bypass(fn () => AuditLog::query()->where('action', 'platform_setting.updated')->sole());
    expect($audit->reason)->toBe('Bangladesh Bank rate 15 Dec')
        ->and($audit->diff['key'])->toBe('fx.bdt_per_usd')
        ->and($audit->diff['after'])->toEqual(123.5);

    // Same value again: no new history row.
    expect(PlatformSetting::set('fx.bdt_per_usd', 123.5, $admin, 'Saving again'))->toBeFalse()
        ->and(DB::table('platform_setting_changes')->count())->toBe(1);

    // Saving the default for a key that was never stored does not pin it.
    expect(PlatformSetting::set('whatsapp.onboarding_cap', 10, $admin, 'No change'))->toBeFalse()
        ->and(DB::table('platform_settings')->where('key', 'whatsapp.onboarding_cap')->exists())->toBeFalse();
});

it('reads through a forever cache that is busted on save', function (): void {
    $admin = settings_admin();
    PlatformSetting::set('vat.rate_percent', 7.5, $admin, 'Test VAT change');

    expect(PlatformSetting::get('vat.rate_percent', 15))->toBe(7.5)
        ->and(Cache::get(PlatformSetting::CACHE_KEY))->toHaveKey('vat.rate_percent');

    // A write behind the cache's back is invisible until the cache is flushed …
    DB::table('platform_settings')->where('key', 'vat.rate_percent')->update(['value' => json_encode(9)]);
    expect(PlatformSetting::get('vat.rate_percent', 15))->toBe(7.5);

    // … and set() flushes it.
    PlatformSetting::set('vat.rate_percent', 10, $admin, 'Another VAT change');
    expect(Cache::has(PlatformSetting::CACHE_KEY))->toBeFalse()
        ->and(PlatformSetting::get('vat.rate_percent', 15))->toBe(10.0);
});

it('validates values against the registry rules', function (string $key, mixed $value): void {
    expect(fn () => PlatformSetting::set($key, $value, settings_admin(), 'Valid reason'))->toThrow(ValidationException::class);
    expect(DB::table('platform_settings')->count())->toBe(0);
})->with([
    'fx not numeric' => ['fx.bdt_per_usd', 'abc'],
    'fx zero' => ['fx.bdt_per_usd', 0],
    'cap not 10/200' => ['whatsapp.onboarding_cap', 50],
    'vat above 100' => ['vat.rate_percent', 120],
    'bad BIN' => ['invoice.seller_bin', '12-34'],
    'empty price table' => ['llm.prices', []],
    'negative price' => ['llm.prices', [['model' => 'gpt-x', 'input' => -1, 'output' => 1]]],
    'duplicate model' => ['llm.prices', [['model' => 'gpt-x', 'input' => 1, 'output' => 1], ['model' => 'gpt-x', 'input' => 2, 'output' => 2]]],
]);

it('requires a reason when saving', function (): void {
    expect(fn () => PlatformSetting::set('fx.bdt_per_usd', 125, settings_admin(), ''))->toThrow(ValidationException::class);
});

it('costs AI calls from the price table', function (): void {
    $usage = new AiUsage(inputTokens: 1_000_000, outputTokens: 1_000_000, cachedInputTokens: 0);

    // Default = config('ai-models.prices'): $0.10 in + $0.50 out = 600,000 micro-USD. Dotted model ids resolve too.
    expect((new CostEstimator)->estimate('anthropic', 'claude-haiku-5-5', $usage))->toBe(600_000)
        ->and((new CostEstimator)->estimate('openai', 'gpt-6.2-sol', $usage))->toBe(11_250_000);

    $rows = collect(LlmPriceTable::defaults())->map(fn (array $r): array => $r['model'] === 'claude-haiku-5-5'
        ? [...$r, 'input' => 0.2, 'output' => 1.0] : $r)->all();
    PlatformSetting::set('llm.prices', $rows, settings_admin(), 'Anthropic price change');

    expect((new CostEstimator)->estimate('anthropic', 'claude-haiku-5-5', $usage))->toBe(1_200_000)
        ->and((new CostEstimator)->estimate('anthropic', 'unknown-model', $usage))->toBe(0);
});

it('uses the FX setting on the admin overview and AI cost pages', function (): void {
    $admin = settings_admin();
    PlatformSetting::set('fx.bdt_per_usd', 125.25, $admin, 'Bangladesh Bank rate');
    $this->actingAs($admin);

    $this->get(route('admin.overview'))->assertOk()->assertInertia(fn (Assert $p) => $p->where('fx_bdt_per_usd', 125.25));
    $this->get(route('admin.ai-cost.index'))->assertOk()->assertInertia(fn (Assert $p) => $p->where('fx_bdt_per_usd', 125.25));
});

it('renders the settings page with values and history', function (): void {
    $admin = settings_admin();
    PlatformSetting::set('fx.bdt_per_usd', 124, $admin, 'Bangladesh Bank rate');
    $this->actingAs($admin);

    $this->get(route('admin.settings.index'))->assertOk()->assertInertia(fn (Assert $p) => $p
        ->component('admin/settings/index')
        ->where('can_edit', true)
        ->has('groups.rates')
        ->has('settings', count(config('platform_settings.settings')))
        ->where('settings.1.key', 'fx.bdt_per_usd')
        ->where('settings.1.value', 124)
        ->where('settings.1.is_default', false)
        ->where('settings.1.updated_by', $admin->name)
        ->has('history', 1)
        ->where('history.0.changes.0', '122 → 124')
        ->where('history.0.reason', 'Bangladesh Bank rate')
        ->has('counters.admin_channels'));
});

it('saves settings from the form as a super admin', function (): void {
    $this->actingAs(settings_admin());

    $prices = LlmPriceTable::defaults();
    $prices[0]['input'] = '0.15';

    $this->put(route('admin.settings.update'), [
        'fx_bdt_per_usd' => '121.75',
        'whatsapp_onboarding_cap' => '200',
        'vat_rate_percent' => '15',
        'llm_prices' => $prices,
        'reason' => 'Quarterly price review',
    ])->assertRedirect()->assertSessionHas('toast', '3 settings saved.');

    expect(PlatformSetting::value('fx.bdt_per_usd'))->toBe(121.75)
        ->and(PlatformSetting::value('whatsapp.onboarding_cap'))->toBe(200)
        ->and(PlatformSetting::value('llm.prices')[0]['input'])->toBe(0.15)
        ->and(DB::table('platform_setting_changes')->pluck('key')->sort()->values()->all())
        ->toBe(['fx.bdt_per_usd', 'llm.prices', 'whatsapp.onboarding_cap']);

    $this->put(route('admin.settings.update'), ['fx_bdt_per_usd' => '121.75', 'reason' => 'Nothing new here'])
        ->assertRedirect()->assertSessionHas('toast.type', 'info');
});

it('rejects invalid form input without saving anything', function (): void {
    $this->actingAs(settings_admin());

    $this->put(route('admin.settings.update'), [
        'fx_bdt_per_usd' => '125',
        'whatsapp_onboarding_cap' => '50',
        'llm_prices' => [['model' => 'bad model!', 'input' => '-1', 'output' => 'x']],
        'reason' => 'no',
    ])->assertSessionHasErrors(['whatsapp_onboarding_cap', 'llm_prices.0.model', 'llm_prices.0.input', 'llm_prices.0.output', 'reason']);

    expect(DB::table('platform_settings')->count())->toBe(0);
});

it('lets other admin roles view but not edit', function (): void {
    $support = settings_admin(PlatformRole::Billing);
    $this->actingAs($support);

    $this->get(route('admin.settings.index'))->assertOk()->assertInertia(fn (Assert $p) => $p->where('can_edit', false));
    $this->put(route('admin.settings.update'), ['fx_bdt_per_usd' => '130', 'reason' => 'Trying to change'])->assertForbidden();

    expect(fn () => app(UpdatePlatformSettings::class)->handle($support, ['fx.bdt_per_usd' => 130], 'Trying to change'))
        ->toThrow(DomainException::class);
    expect(PlatformSetting::value('fx.bdt_per_usd'))->toBe(AdminStats::BDT_PER_USD);
});

it('forbids platform settings to non-admins', function (): void {
    $this->actingAsMember();

    $this->get(route('admin.settings.index'))->assertForbidden();
    $this->put(route('admin.settings.update'), ['fx_bdt_per_usd' => '130', 'reason' => 'Trying to change'])->assertForbidden();

    expect(DB::table('platform_settings')->count())->toBe(0);

    // A platform admin whose role has no access to the module (support) is denied by the permission matrix.
    $this->actingAs(settings_admin(PlatformRole::Support));
    $this->get(route('admin.settings.index'))->assertForbidden();
    $this->put(route('admin.settings.update'), ['fx_bdt_per_usd' => '130', 'reason' => 'Trying to change'])->assertForbidden();
});

it('rejects unknown keys in the action', function (): void {
    expect(fn () => app(UpdatePlatformSettings::class)->handle(settings_admin(), ['nope.key' => 1], 'Valid reason'))
        ->toThrow(DomainException::class);
});
