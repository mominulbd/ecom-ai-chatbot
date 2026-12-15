<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Workspace\Admin;

use App\Enums\Channels\WaitlistStatus;
use App\Enums\ChannelStatus;
use App\Http\Controllers\Controller;
use App\Models\WhatsappWaitlistEntry;
use App\Services\Workspace\AdminCompliance;
use App\Services\Workspace\AdminStats;
use App\Support\Platform\AdminAccess;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Base for admin console pages (routes/admin/*.php: auth, verified, platform.admin; tenant scope bypassed).
 * Adds the admin sidebar counters (`counters.admin_*`) and the admin's permissions (`admin_access`) to every page.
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
                // WhatsApp slots: merchants waiting for an Embedded Signup slot.
                'admin_whatsapp' => WhatsappWaitlistEntry::query()->where('status', WaitlistStatus::Waiting->value)->count(),
                // Compliance: open data requests that failed or passed the 30-day SLA.
                'admin_compliance' => AdminCompliance::attentionCount(),
            ]),
            // Current admin's role + module levels (resources/js/hooks/use-admin-access.ts).
            'admin_access' => fn (): array => AdminAccess::forFrontend(AdminAccess::user()),
        ]);
    }
}
