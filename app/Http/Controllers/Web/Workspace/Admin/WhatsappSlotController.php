<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Workspace\Admin;

use App\Actions\Channels\WhatsappSlots\CancelWaitlistEntry;
use App\Actions\Channels\WhatsappSlots\MoveWaitlistEntry;
use App\Actions\Channels\WhatsappSlots\NotifyWhatsappWaitlist;
use App\Actions\Channels\WhatsappSlots\ReleaseWhatsappSlot;
use App\Actions\Channels\WhatsappSlots\ReserveWhatsappSlot;
use App\Actions\Channels\WhatsappSlots\SetWaitlistPriority;
use App\Enums\Channels\WaitlistPriority;
use App\Enums\Channels\WaitlistStatus;
use App\Enums\WorkspaceStatus;
use App\Http\Requests\Channels\WhatsappSlots\AdminWhatsappSlotRequest;
use App\Models\User;
use App\Models\WhatsappWaitlistEntry;
use App\Models\Workspace;
use App\Services\Channels\WhatsAppSlots;
use App\Services\Workspace\AdminStats;
use App\Support\Platform\PlatformSetting;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Str;
use Inertia\Response;

/**
 * Admin console · WhatsApp onboarding slots (Figma 34:142995 default + waitlist, 34:143729 cap reached).
 * Rolling 7-day Embedded Signup count vs the Meta cap, the waitlist (paid > pilot > trial) and reservations.
 */
class WhatsappSlotController extends AdminController
{
    public function index(WhatsAppSlots $slots): Response
    {
        return AdminStats::platform(function () use ($slots): Response {
            $slots->expireReservations();
            $slots->refreshPriorities();

            $cap = $slots->cap();
            $used = $slots->used();
            $reserved = $slots->reserved();
            $queue = $slots->queue()->load(['workspace:id,name,plan,status', 'workspace.subscription:id,workspace_id,plan_key,status']);
            $waiting = $queue->where('status', WaitlistStatus::Waiting)->count();
            $series = $slots->dailySeries();
            $perDay = $used > 0 ? $used / WhatsAppSlots::WINDOW_DAYS : $cap / WhatsAppSlots::WINDOW_DAYS;

            return $this->render('admin/whatsapp/index', [
                'usage' => [
                    'cap' => $cap,
                    'used' => $used,
                    'reserved' => $reserved,
                    'free' => max(0, $cap - $used - $reserved),
                    'next_free_at' => $slots->nextFreeAt()?->toIso8601String(),
                    'frees' => $slots->upcomingFrees(3)->map(fn (array $f): array => [...$f, 'at' => $f['at']->toIso8601String()])->values(),
                    'series' => $series,
                ],
                'tier' => [
                    'cap' => $cap,
                    'next' => $cap < WhatsAppSlots::NEXT_TIER ? WhatsAppSlots::NEXT_TIER : null,
                    'verification' => (string) PlatformSetting::get('whatsapp.access_verification', 'in_review'),
                    'clear_days' => $waiting > 0 && $perDay > 0 ? (int) ceil($waiting / $perDay) : 0,
                ],
                'waitlist' => [
                    'total' => $queue->count(),
                    'waiting' => $waiting,
                    'entries' => $queue->values()->map(fn (WhatsappWaitlistEntry $e, int $i): array => $this->entry($e, $i + 1)),
                ],
                'tenants' => Workspace::query()->where('status', WorkspaceStatus::Active->value)->orderBy('name')->limit(500)->get(['id', 'name'])
                    ->map(fn (Workspace $w): array => ['id' => $w->id, 'name' => $w->name]),
            ]);
        });
    }

    public function reserve(AdminWhatsappSlotRequest $request, ReserveWhatsappSlot $action): RedirectResponse
    {
        $workspace = AdminStats::platform(fn () => Workspace::query()->whereKey($request->validated('workspace_id'))->firstOrFail());

        return $this->doReserve($request, $workspace, $action);
    }

    public function reserveEntry(AdminWhatsappSlotRequest $request, WhatsappWaitlistEntry $entry, ReserveWhatsappSlot $action): RedirectResponse
    {
        return $this->doReserve($request, $entry->workspace, $action);
    }

    public function release(AdminWhatsappSlotRequest $request, WhatsappWaitlistEntry $entry, ReleaseWhatsappSlot $action): RedirectResponse
    {
        $action->handle($entry, (string) $request->validated('reason'));

        return back()->with('toast', __('whatsapp_slots.admin.released', ['name' => $entry->workspace->name]));
    }

    public function move(AdminWhatsappSlotRequest $request, WhatsappWaitlistEntry $entry, MoveWaitlistEntry $action): RedirectResponse
    {
        $direction = (string) $request->validated('direction');
        $action->handle($entry, $direction, (string) $request->validated('reason'));

        return back()->with('toast', __('whatsapp_slots.admin.moved', ['name' => $entry->workspace->name, 'direction' => $direction]));
    }

    public function priority(AdminWhatsappSlotRequest $request, WhatsappWaitlistEntry $entry, SetWaitlistPriority $action): RedirectResponse
    {
        $priority = $request->validated('priority');
        $action->handle($entry, $priority === null ? null : WaitlistPriority::from((string) $priority), (string) $request->validated('reason'));

        return back()->with('toast', $priority === null
            ? __('whatsapp_slots.admin.priority_cleared', ['name' => $entry->workspace->name])
            : __('whatsapp_slots.admin.priority_set', ['name' => $entry->workspace->name, 'priority' => $priority]));
    }

    public function cancel(AdminWhatsappSlotRequest $request, WhatsappWaitlistEntry $entry, CancelWaitlistEntry $action): RedirectResponse
    {
        $action->handle($entry, (string) $request->validated('reason'));

        return back()->with('toast', __('whatsapp_slots.admin.cancelled', ['name' => $entry->workspace->name]));
    }

    public function notify(AdminWhatsappSlotRequest $request, NotifyWhatsappWaitlist $action): RedirectResponse
    {
        return back()->with('toast', __('whatsapp_slots.admin.notified', ['count' => $action->handle()]));
    }

    private function doReserve(AdminWhatsappSlotRequest $request, Workspace $workspace, ReserveWhatsappSlot $action): RedirectResponse
    {
        /** @var User $admin */
        $admin = $request->user();
        $entry = $action->handle($workspace, $admin, (int) ($request->validated('hours') ?? WhatsAppSlots::DEFAULT_RESERVE_HOURS), $request->validated('note'));

        return back()->with('toast', __('whatsapp_slots.admin.reserved', [
            'name' => $workspace->name,
            'until' => $entry->reserved_until?->timezone(AdminStats::TZ)->format('D j M, H:i'),
        ]));
    }

    /**
     * @return array<string, mixed>
     */
    private function entry(WhatsappWaitlistEntry $e, int $position): array
    {
        $ws = $e->workspace;
        $sub = $ws->subscription;

        return [
            'id' => $e->id,
            'position' => $position,
            'workspace_id' => $e->workspace_id,
            'name' => $ws->name,
            'plan' => $sub ? Str::headline($sub->plan_key).($sub->status->value === 'trialing' ? ' trial' : '') : Str::headline($ws->plan),
            'suspended' => $ws->status === WorkspaceStatus::Suspended,
            'priority' => $e->effectivePriority()->value,
            'priority_derived' => $e->priority->value,
            'priority_overridden' => $e->priority_override !== null,
            'status' => $e->status->value,
            'requested_at' => $e->requested_at->toIso8601String(),
            'reserved_until' => $e->isActiveReservation() ? $e->reserved_until?->toIso8601String() : null,
            'notified_at' => $e->notified_at?->toIso8601String(),
            'note' => $e->note,
        ];
    }
}
