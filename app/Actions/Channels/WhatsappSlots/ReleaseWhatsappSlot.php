<?php

declare(strict_types=1);

namespace App\Actions\Channels\WhatsappSlots;

use App\Enums\ActorType;
use App\Enums\Channels\WaitlistStatus;
use App\Exceptions\DomainException;
use App\Models\WhatsappWaitlistEntry;
use App\Support\Audit;
use App\Support\Tenancy\CurrentWorkspace;

/** Release a reservation: the merchant goes back to waiting (keeps its place) and the slot frees up. Audited. */
final class ReleaseWhatsappSlot
{
    public function handle(WhatsappWaitlistEntry $entry, string $reason): WhatsappWaitlistEntry
    {
        if ($entry->status !== WaitlistStatus::Reserved) {
            throw DomainException::make('NOT_RESERVED', __('whatsapp_slots.admin.not_reserved'), 409);
        }

        return CurrentWorkspace::bypass(function () use ($entry, $reason): WhatsappWaitlistEntry {
            $until = $entry->reserved_until?->toIso8601String();
            $entry->forceFill(['status' => WaitlistStatus::Waiting, 'reserved_at' => null, 'reserved_until' => null, 'reserved_by' => null])->save();

            Audit::record('admin.whatsapp_slot_released', $entry, ['reserved_until' => $until],
                reason: $reason, actor: ActorType::PlatformAdmin, workspaceId: $entry->workspace_id);

            return $entry;
        });
    }
}
