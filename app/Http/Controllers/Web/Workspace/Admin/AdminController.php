<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Workspace\Admin;

use App\Enums\ChannelStatus;
use App\Http\Controllers\Controller;
use App\Services\Workspace\AdminStats;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Base for admin console pages (routes/admin/*.php: auth, verified, platform.admin; tenant scope bypassed).
 * Adds the admin sidebar counters (`counters.admin_*`) to every page.
 */
abstract class AdminController extends Controller
{
    /**
     * @param  array<string, mixed>  $props
     */
    protected function render(string $component, array $props = []): Response
    {
        return Inertia::render($component, [
            ...$props,
            'counters' => fn (): array => AdminStats::platform(fn (): array => [
                'admin_channels' => DB::table('channels')->whereNull('disconnected_at')
                    ->whereIn('status', [ChannelStatus::NeedsReauth->value, ChannelStatus::Error->value])->count(),
            ]),
        ]);
    }
}
