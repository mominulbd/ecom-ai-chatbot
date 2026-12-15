<?php

declare(strict_types=1);

namespace App\Actions\Channels\WhatsappSlots;

use App\Enums\ActorType;
use App\Enums\Channels\WaitlistStatus;
use App\Enums\WorkspaceStatus;
use App\Exceptions\DomainException;
use App\Models\User;
use App\Models\WhatsappWaitlistEntry;
use App\Models\Workspace;
use App\Notifications\WhatsappSlots\WhatsappSlotReserved;
use App\Services\Channels\WhatsAppSlots;
use App\Support\Audit;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\DB;

/**
 * Platform admin reserves a WhatsApp onboarding slot for a tenant for `$hours` (default 48 h). Creates the
 * waitlist entry when the tenant is not queued yet. Needs a free slot (an active reservation can be extended).
 * Notifies the tenant's owner and admins (in-app + email). Audited.
 */
final class ReserveWhatsappSlot
{
    public function __construct(private readonly WhatsAppSlots $slots) {}

    public function handle(Workspace $workspace, User $admin, int $hours = WhatsAppSlots::DEFAULT_RESERVE_HOURS, ?string $note = null): WhatsappWaitlistEntry
    {
        if ($workspace->status === WorkspaceStatus::Suspended) {
            throw DomainException::make('WORKSPACE_SUSPENDED', __('whatsapp_slots.admin.suspended'), 409);
        }

        $entry = CurrentWorkspace::bypass(function () use ($workspace, $admin, $hours, $note): WhatsappWaitlistEntry {
            return DB::transaction(function () use ($workspace, $admin, $hours, $note): WhatsappWaitlistEntry {
                // Serialise reservations so two admins cannot hand out the same last slot.
                DB::statement('select pg_advisory_xact_lock(hashtext(?))', ['whatsapp_slots']);

                $entry = $this->slots->openEntry($workspace) ?? $this->slots->join($workspace, null);
                $extending = $entry->isActiveReservation();
                if (! $extending && $this->slots->free() < 1) {
                    $next = $this->slots->upcomingFrees(1)->first()['at'] ?? null;
                    throw DomainException::make('NO_FREE_SLOT', $next
                        ? __('whatsapp_slots.admin.no_free_slot', ['at' => $next->timezone('Asia/Dhaka')->format('D j M, H:i')])
                        : __('whatsapp_slots.admin.no_free_slot_now'), 409);
                }

                $entry->forceFill([
                    'status' => WaitlistStatus::Reserved,
                    'reserved_at' => now(),
                    'reserved_until' => now()->addHours($hours),
                    'reserved_by' => $admin->id,
                    'notified_at' => now(),
                    'note' => $note ?? $entry->note,
                ])->save();

                Audit::record('admin.whatsapp_slot_reserved', $entry, [
                    'hours' => $hours,
                    'reserved_until' => $entry->reserved_until?->toIso8601String(),
                    'extended' => $extending,
                ], reason: $note, actor: ActorType::PlatformAdmin, workspaceId: $workspace->id);

                return $entry;
            });
        });

        (new WhatsappSlotReserved($workspace, $hours, (string) $entry->reserved_until?->toIso8601String()))->send();

        return $entry;
    }
}
