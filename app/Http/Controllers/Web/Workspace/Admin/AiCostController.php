<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Workspace\Admin;

use App\Services\Workspace\AdminStats;
use Illuminate\Http\Request;
use Inertia\Response;

/**
 * Usage & AI token costs per tenant per provider (Figma 36:28949), from ai_usage_events.
 */
class AiCostController extends AdminController
{
    public function index(Request $request): Response
    {
        $days = in_array((int) $request->query('days', 30), [7, 30, 90], true) ? (int) $request->query('days', 30) : 30;

        return $this->render('admin/ai-cost/index', AdminStats::aiCost($days));
    }
}
