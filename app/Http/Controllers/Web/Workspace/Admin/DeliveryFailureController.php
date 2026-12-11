<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Workspace\Admin;

use App\Actions\Workspace\Admin\RetryFailedMessages;
use App\Http\Requests\Workspace\Admin\RetryDeliveryRequest;
use App\Services\Workspace\AdminDeliveryErrors;
use App\Services\Workspace\AdminStats;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Response;

/**
 * Outbound delivery failures (Figma 36:45592): failed sends grouped by channel and error code with a
 * plain-language explanation and a safe retry. No message content is shown.
 */
class DeliveryFailureController extends AdminController
{
    public function index(Request $request): Response
    {
        $hours = match ($request->query('range')) {
            '7d' => 24 * 7,
            '30d' => 24 * 30,
            default => 24,
        };

        return AdminStats::platform(function () use ($hours, $request): Response {
            $base = DB::table('messages as m')->join('channels as c', 'c.id', '=', 'm.channel_id')
                ->where('m.delivery_status', 'failed')->where('m.created_at', '>=', now()->subHours($hours));

            $groups = (clone $base)->groupBy('c.type', 'm.error_code')->orderByDesc('n')->limit(50)
                ->get(['c.type', 'm.error_code', DB::raw('count(*) as n'), DB::raw('count(distinct m.workspace_id) as tenants'), DB::raw('max(m.created_at) as last_at')])
                ->map(fn ($r): array => [
                    'channel_type' => $r->type,
                    'error_code' => $r->error_code ?? 'unknown',
                    'count' => (int) $r->n,
                    'tenants' => (int) $r->tenants,
                    'last_at' => $r->last_at,
                    ...AdminDeliveryErrors::explain($r->type, $r->error_code),
                ]);

            return $this->render('admin/delivery-failures/index', [
                'range' => $request->query('range', '24h'),
                'groups' => $groups,
                'by_channel' => (clone $base)->groupBy('c.type')->selectRaw('c.type, count(*) as n')->pluck('n', 'type')->map(fn ($n): int => (int) $n),
                'top_tenants' => (clone $base)->join('workspaces as w', 'w.id', '=', 'm.workspace_id')
                    ->groupBy('w.id', 'w.name')->orderByDesc('n')->limit(5)
                    ->get(['w.id', 'w.name', DB::raw('count(*) as n')])
                    ->map(fn ($r): array => ['id' => $r->id, 'name' => $r->name, 'count' => (int) $r->n]),
                'total' => (clone $base)->count(),
            ]);
        });
    }

    public function retry(RetryDeliveryRequest $request, RetryFailedMessages $action): RedirectResponse
    {
        $count = AdminStats::platform(fn () => $action->handle($request->validated('channel_type'), $request->validated('error_code')));

        return back()->with('toast', $count > 0
            ? __('admin.delivery.retried', ['count' => $count])
            : ['type' => 'warning', 'message' => __('admin.delivery.not_retryable')]);
    }
}
