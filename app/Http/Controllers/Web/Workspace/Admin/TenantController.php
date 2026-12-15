<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Workspace\Admin;

use App\Actions\Workspace\Admin\Channels\NotifyChannelTenant;
use App\Actions\Workspace\Admin\SuspendWorkspace;
use App\Actions\Workspace\Admin\UnsuspendWorkspace;
use App\Enums\ChannelStatus;
use App\Http\Requests\Workspace\Admin\TenantStatusRequest;
use App\Http\Resources\Core\MemberResource;
use App\Http\Resources\Workspace\Admin\AuditLogResource;
use App\Http\Resources\Workspace\Admin\ChannelHealthResource;
use App\Http\Resources\Workspace\Admin\ImpersonationSessionResource;
use App\Http\Resources\Workspace\Admin\TenantResource;
use App\Models\AuditLog;
use App\Models\Channel;
use App\Models\FeatureFlagOverride;
use App\Models\ImpersonationSession;
use App\Models\Workspace;
use App\Services\Workspace\AdminStats;
use App\Services\Workspace\Impersonation;
use App\Support\Platform\PlatformSetting;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Response;

/**
 * Tenants list (Figma 33:74821) and tenant detail (33:76165 & tabs). Plan/status are read-only here:
 * plan and subscription changes belong to the billing module.
 */
class TenantController extends AdminController
{
    public function index(Request $request): Response
    {
        $filters = $request->only(['q', 'status', 'health', 'plan', 'channel']);

        return AdminStats::platform(fn (): Response => $this->render('admin/tenants/index', [
            'filters' => (object) $filters,
            'counts' => AdminStats::tenantCounts(),
            'plans' => DB::table('workspaces')->whereNull('deleted_at')->distinct()->orderBy('plan')->pluck('plan'),
            'tenants' => TenantResource::collection(
                AdminStats::tenantsQuery($filters)->paginate(12)->withQueryString(),
            ),
        ]));
    }

    public function show(Request $request, Workspace $workspace): Response
    {
        $tab = in_array($request->query('tab'), ['overview', 'members', 'channels', 'usage', 'audit'], true) ? $request->query('tab') : 'overview';

        return AdminStats::platform(function () use ($workspace, $tab, $request): Response {
            $tenant = AdminStats::tenantsQuery([])->whereKey($workspace->id)->firstOrFail();
            $since = now()->subDays(30);

            $channels = Channel::query()->forWorkspace($workspace)->whereNull('disconnected_at')
                ->withCount([
                    'messages as sent_24h' => fn ($q) => $q->where('direction', 'outbound')->where('delivery_status', '!=', 'failed')->where('created_at', '>=', now()->subDay()),
                    'messages as failed_24h' => fn ($q) => $q->where('delivery_status', 'failed')->where('created_at', '>=', now()->subDay()),
                ])
                // "Notified X ago" on the tenant channel cards (24 h notify cooldown).
                ->addSelect(['last_notified_at' => AuditLog::query()->select('created_at')
                    ->where('action', NotifyChannelTenant::AUDIT_ACTION)
                    ->whereRaw('audit_logs.target_id = channels.id::text')
                    ->latest('created_at')->limit(1)])
                ->orderBy('type')->get();

            $usage = [
                'ai_replies' => (int) DB::table('usage_counters')->where('workspace_id', $workspace->id)->where('metric', 'ai_replies')->where('day', '>=', $since->toDateString())->sum('value'),
                'members' => $workspace->memberships()->count(),
                'channels' => $channels->count(),
                'products' => DB::table('products')->where('workspace_id', $workspace->id)->whereNull('deleted_at')->count(),
                'knowledge' => DB::table('knowledge_items')->where('workspace_id', $workspace->id)->count()
                    + DB::table('knowledge_documents')->where('workspace_id', $workspace->id)->count(),
                'orders_30d' => DB::table('orders')->where('workspace_id', $workspace->id)->where('created_at', '>=', $since)->count(),
                'conversations_30d' => DB::table('conversations')->where('workspace_id', $workspace->id)->where('created_at', '>=', $since)->count(),
            ];

            $ai = DB::table('ai_usage_events')->where('workspace_id', $workspace->id)->where('created_at', '>=', $since)
                ->groupBy('provider', 'model')->orderByDesc('cost')
                ->get(['provider', 'model', DB::raw('sum(cost_usd_micros) as cost'), DB::raw('sum(input_tokens + output_tokens) as tokens'), DB::raw('count(*) filter (where is_reply) as replies')])
                ->map(fn ($r): array => ['provider' => $r->provider, 'model' => $r->model, 'cost_usd_micros' => (int) $r->cost, 'tokens' => (int) $r->tokens, 'replies' => (int) $r->replies]);

            $replies = DB::table('messages')->where('workspace_id', $workspace->id)->where('direction', 'outbound')->where('created_at', '>=', $since)
                ->selectRaw("count(*) filter (where sender_type = 'ai') as ai, count(*) filter (where sender_type = 'agent') as human")->first();
            $handoffs = DB::table('conversations')->where('workspace_id', $workspace->id)->where('created_at', '>=', $since)->whereNotNull('handoff_reason')->count();

            $owner = $workspace->owner;

            return $this->render('admin/tenants/show', [
                'tab' => $tab,
                'tenant' => TenantResource::make($tenant)->resolve(),
                'owner' => $owner === null ? null : [
                    'id' => $owner->id,
                    'name' => $owner->name,
                    'email' => $owner->email,
                    'locale' => $owner->locale->value,
                    'two_factor' => $owner->two_factor_confirmed_at !== null,
                    'last_login_at' => $owner->last_login_at?->toIso8601String(),
                ],
                'members' => MemberResource::collection($workspace->memberships()->with('user')->orderBy('created_at')->get())->resolve(),
                'members_2fa' => DB::table('workspace_user as m')->join('users as u', 'u.id', '=', 'm.user_id')->where('m.workspace_id', $workspace->id)->whereNotNull('u.two_factor_confirmed_at')->count(),
                'channels' => ChannelHealthResource::collection($channels)->resolve(),
                'usage' => $usage,
                'series' => AdminStats::dailySeries(30, $workspace->id),
                'replies_30d' => ['ai' => (int) ($replies->ai ?? 0), 'human' => (int) ($replies->human ?? 0), 'handoffs' => $handoffs],
                'ai_cost' => ['by_model' => $ai->values()->all(), 'total_usd_micros' => (int) $ai->sum('cost_usd_micros'), 'tokens' => (int) $ai->sum('tokens')],
                'fx_bdt_per_usd' => (float) PlatformSetting::get('fx.bdt_per_usd', AdminStats::BDT_PER_USD),
                'overrides' => FeatureFlagOverride::query()->with('flag:id,key')->where('workspace_id', $workspace->id)->get()
                    ->map(fn (FeatureFlagOverride $o): array => ['key' => $o->flag?->key, 'enabled' => $o->enabled, 'reason' => $o->reason])->values(),
                'activity' => AuditLogResource::collection(AuditLog::query()->with(['actor:id,name,email,is_platform_admin'])
                    ->where('workspace_id', $workspace->id)->where('action', '!=', 'impersonation.page_view')
                    ->latest('created_at')->limit($tab === 'audit' ? 100 : 5)->get())->resolve(),
                'impersonations' => ImpersonationSessionResource::collection(ImpersonationSession::query()->with('admin:id,name,email')
                    ->where('workspace_id', $workspace->id)->latest('started_at')->limit(5)->get())->resolve(),
                'active_impersonation' => Impersonation::active($request)?->workspace_id === $workspace->id,
                'channel_issue_count' => $channels->whereIn('status', [ChannelStatus::NeedsReauth, ChannelStatus::Error])->count(),
            ]);
        });
    }

    public function suspend(TenantStatusRequest $request, Workspace $workspace, SuspendWorkspace $action): RedirectResponse
    {
        $action->handle($workspace, $request->validated('reason'));

        return back()->with('toast', __('admin.tenants.suspended', ['name' => $workspace->name]));
    }

    public function unsuspend(TenantStatusRequest $request, Workspace $workspace, UnsuspendWorkspace $action): RedirectResponse
    {
        $action->handle($workspace, $request->validated('reason'));

        return back()->with('toast', __('admin.tenants.unsuspended', ['name' => $workspace->name]));
    }
}
