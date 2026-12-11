<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Workspace\Admin;

use App\Http\Resources\Workspace\Admin\AuditLogResource;
use App\Models\AuditLog;
use App\Services\Workspace\AdminStats;
use Inertia\Response;

/**
 * Admin console overview (Figma 33:14414).
 */
class OverviewController extends AdminController
{
    public function __invoke(): Response
    {
        return $this->render('admin/overview', [
            ...AdminStats::overview(),
            'fx_bdt_per_usd' => AdminStats::BDT_PER_USD,
            'recent_activity' => AdminStats::platform(fn () => AuditLogResource::collection(
                AuditLog::query()->with(['actor:id,name,email,is_platform_admin', 'workspace:id,name'])
                    ->where('actor_type', 'platform_admin')
                    ->where('action', '!=', 'impersonation.page_view')
                    ->latest('created_at')->limit(5)->get(),
            )->resolve()),
        ]);
    }
}
