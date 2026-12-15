<?php

declare(strict_types=1);

use App\Actions\Channels\MetaCallbacks;
use App\Enums\ChannelStatus;
use App\Enums\DataDeletionSource;
use App\Enums\DataDeletionStatus;
use App\Enums\PlatformRole;
use App\Models\AuditLog;
use App\Models\Channel;
use App\Models\DataDeletionRequest;
use App\Models\PlatformAdmin;
use App\Models\User;
use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;

function compliance_admin(): User
{
    $user = User::factory()->platformAdmin()->create();
    PlatformAdmin::query()->create(['user_id' => $user->id, 'role' => PlatformRole::SuperAdmin]);

    return $user;
}

/**
 * @param  array<string, mixed>  $attrs
 */
function deletion_request(array $attrs = []): DataDeletionRequest
{
    return DataDeletionRequest::query()->create([
        'source' => DataDeletionSource::MetaCallback,
        'provider_user_id' => (string) random_int(100000000, 999999999),
        'confirmation_code' => Str::lower(Str::random(20)),
        'status' => DataDeletionStatus::Completed,
        'completed_at' => now(),
        ...$attrs,
    ]);
}

function compliance_audits(string $action): int
{
    return CurrentWorkspace::bypass(fn () => AuditLog::query()->where('action', $action)->count());
}

it('forbids the compliance console to non-admins', function (): void {
    $req = deletion_request(['status' => DataDeletionStatus::Failed, 'completed_at' => null]);
    $this->actingAsMember();

    $this->get(route('admin.compliance.index'))->assertForbidden();
    $this->get(route('admin.compliance.export'))->assertForbidden();
    $this->post(route('admin.compliance.rerun', $req))->assertForbidden();
    $this->post(route('admin.compliance.resolve', $req), ['reason' => 'Handled by hand'])->assertForbidden();

    expect($req->fresh()->status)->toBe(DataDeletionStatus::Failed);
});

it('lists open requests by default with stats, tabs and the overdue flag', function (): void {
    $ws = Workspace::factory()->create(['name' => 'Glow Skincare BD']);
    deletion_request(['workspace_id' => $ws->id]);
    $overdue = deletion_request(['status' => DataDeletionStatus::Received, 'completed_at' => null]);
    $overdue->forceFill(['created_at' => now()->subDays(35)])->save();
    $failed = deletion_request(['status' => DataDeletionStatus::Failed, 'completed_at' => null, 'error' => 'boom', 'workspace_id' => $ws->id]);
    deletion_request(['source' => DataDeletionSource::MetaDeauthorize]);

    $this->actingAs(compliance_admin());

    $this->get(route('admin.compliance.index'))->assertOk()->assertInertia(fn (Assert $p) => $p
        ->component('admin/compliance/index')
        ->where('filters.status', 'open')
        ->where('requests.meta.total', 2)
        ->where('counts.open', 2)
        ->where('counts.failed', 1)
        ->where('counts.completed', 2)
        ->where('counts.all', 4)
        ->where('kpis.overdue', 1)
        ->where('kpis.open', 2)
        ->where('kpis.callbacks_30d', 2)
        ->has('kpis.series.received', 14)
        ->where('requests.data.0.id', $failed->id)
        ->where('requests.data.0.workspace.name', 'Glow Skincare BD')
        ->where('requests.data.0.overdue', false)
        ->where('requests.data.1.id', $overdue->id)
        ->where('requests.data.1.overdue', true)
        ->where('selected.id', $failed->id)
        ->where('workspace_deletions', null));
});

it('filters by status, type, date and search', function (): void {
    $cb = deletion_request(['provider_user_id' => '6300008812']);
    $deauth = deletion_request(['source' => DataDeletionSource::MetaDeauthorize, 'provider_user_id' => '1784100001']);
    $old = deletion_request();
    $old->forceFill(['created_at' => now()->subDays(40)])->save();

    $this->actingAs(compliance_admin());

    $this->get(route('admin.compliance.index', ['status' => 'all', 'type' => 'meta_deauthorize']))
        ->assertInertia(fn (Assert $p) => $p->where('requests.meta.total', 1)->where('requests.data.0.id', $deauth->id));

    $this->get(route('admin.compliance.index', ['status' => 'completed', 'range' => '30']))
        ->assertInertia(fn (Assert $p) => $p->where('requests.meta.total', 2));

    $this->get(route('admin.compliance.index', ['status' => 'all', 'q' => '63000088']))
        ->assertInertia(fn (Assert $p) => $p->where('requests.meta.total', 1)->where('requests.data.0.id', $cb->id));

    $this->get(route('admin.compliance.index', ['status' => 'failed']))
        ->assertInertia(fn (Assert $p) => $p->where('requests.meta.total', 0));

    $this->get(route('admin.compliance.index', ['status' => 'all', 'request' => $old->id]))
        ->assertInertia(fn (Assert $p) => $p->where('selected.id', $old->id));
});

it('lists soft-deleted workspaces in the workspace deletions tab', function (): void {
    $gone = Workspace::factory()->create(['name' => 'Sylhet Tea Corner']);
    $gone->delete();
    Workspace::factory()->create(['name' => 'Still Here']);

    $this->actingAs(compliance_admin());

    $this->get(route('admin.compliance.index', ['status' => 'workspaces']))->assertOk()
        ->assertInertia(fn (Assert $p) => $p
            ->where('requests', null)
            ->where('counts.workspaces', 1)
            ->where('workspace_deletions.meta.total', 1)
            ->where('workspace_deletions.data.0.name', 'Sylhet Tea Corner')
            ->where('workspace_deletions.data.0.days_left', 30));
});

it('re-runs a failed deletion and audits it', function (): void {
    $ws = Workspace::factory()->create();
    $channel = CurrentWorkspace::runAs($ws, fn () => Channel::factory()->create(['settings' => ['meta_user_id' => '555000111']]));
    $req = deletion_request(['provider_user_id' => '555000111', 'status' => DataDeletionStatus::Failed, 'completed_at' => null, 'error' => 'timeout']);

    $this->actingAs(compliance_admin());

    $this->post(route('admin.compliance.rerun', $req))->assertRedirect()->assertSessionHas('toast');

    $req->refresh();
    expect($req->status)->toBe(DataDeletionStatus::Completed)
        ->and($req->attempts)->toBe(2)
        ->and($req->error)->toBeNull()
        ->and($req->workspace_id)->toBe($ws->id)
        ->and($req->channel_id)->toBe($channel->id)
        ->and($req->deleted['channels'])->toBe(1)
        ->and(collect($req->timeline)->pluck('event')->all())->toContain('rerun', 'completed')
        ->and(compliance_audits('admin.data_deletion_rerun'))->toBe(1);

    $fresh = CurrentWorkspace::runAs($ws, fn () => $channel->fresh());
    expect($fresh->status)->toBe(ChannelStatus::Disconnected)->and($fresh->access_token)->toBeNull();

    // Completed requests and deauthorize events cannot be re-run.
    $this->post(route('admin.compliance.rerun', $req))->assertSessionHas('toast.code', 'ALREADY_COMPLETED');
    $deauth = deletion_request(['source' => DataDeletionSource::MetaDeauthorize, 'status' => DataDeletionStatus::Failed, 'completed_at' => null]);
    $this->post(route('admin.compliance.rerun', $deauth))->assertSessionHas('toast.code', 'NOT_RERUNNABLE');
    expect(compliance_audits('admin.data_deletion_rerun'))->toBe(1);
});

it('marks a request resolved with an audited reason', function (): void {
    $req = deletion_request(['status' => DataDeletionStatus::Failed, 'completed_at' => null]);
    $admin = compliance_admin();
    $this->actingAs($admin);

    $this->post(route('admin.compliance.resolve', $req), ['reason' => 'x'])->assertSessionHasErrors('reason');

    $this->post(route('admin.compliance.resolve', $req), ['reason' => 'Data removed manually by support'])
        ->assertRedirect()->assertSessionHas('toast');

    $req->refresh();
    expect($req->status)->toBe(DataDeletionStatus::Completed)
        ->and($req->resolved_by)->toBe($admin->id)
        ->and($req->resolution_reason)->toBe('Data removed manually by support')
        ->and($req->resolved_at)->not->toBeNull();

    $log = CurrentWorkspace::bypass(fn () => AuditLog::query()->where('action', 'admin.data_deletion_resolved')->sole());
    expect($log->reason)->toBe('Data removed manually by support');

    $this->get(route('admin.compliance.index', ['status' => 'all']))
        ->assertInertia(fn (Assert $p) => $p->where('requests.data.0.resolution.reason', 'Data removed manually by support')
            ->where('requests.data.0.open', false)->where('counts.open', 0));
});

it('exports the register as CSV', function (): void {
    $req = deletion_request(['provider_user_id' => '777000222']);
    $this->actingAs(compliance_admin());

    $response = $this->get(route('admin.compliance.export', ['status' => 'all']))->assertOk();
    $csv = $response->streamedContent();

    expect($csv)->toContain('provider_user_id')->toContain('777000222')->toContain(strtoupper(substr($req->confirmation_code, 0, 6)));
});

it('persists the tenant, channel and timeline for deauthorize callbacks', function (): void {
    $ws = Workspace::factory()->create();
    $channel = CurrentWorkspace::runAs($ws, fn () => Channel::factory()->create(['settings' => ['meta_user_id' => '888000333']]));

    $n = app(MetaCallbacks::class)->deauthorize(['user_id' => '888000333']);

    $req = DataDeletionRequest::query()->where('source', DataDeletionSource::MetaDeauthorize)->sole();
    expect($n)->toBe(1)
        ->and($req->workspace_id)->toBe($ws->id)
        ->and($req->channel_id)->toBe($channel->id)
        ->and($req->deleted['channels'])->toBe(1)
        ->and(collect($req->timeline)->pluck('event')->all())->toBe(['received', 'channels_reauth', 'completed']);

    $result = app(MetaCallbacks::class)->dataDeletion(['user_id' => '999000444']);
    $cb = DataDeletionRequest::query()->where('confirmation_code', $result['confirmation_code'])->sole();
    expect($cb->status)->toBe(DataDeletionStatus::Completed)
        ->and(collect($cb->timeline)->pluck('event')->all())->toBe(['received', 'processing', 'channels_disconnected', 'identities_deleted', 'completed']);
});
