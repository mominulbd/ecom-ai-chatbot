<?php

declare(strict_types=1);

namespace App\Actions\Channels\WhatsappSlots;

use App\Enums\ActorType;
use App\Enums\Channels\WaitlistStatus;
use App\Exceptions\DomainException;
use App\Models\WhatsappWaitlistEntry;
use App\Support\Audit;
use App\Support\Tenancy\CurrentWorkspace;

/**
 * Close a waitlist entry (admin with a reason, or the tenant leaving the queue). Frees a held reservation.
 */
final class CancelWaitlistEntry
{
    public function handle(WhatsappWaitlistEntry $entry, ?string $reason, bool $byAdmin = true): WhatsappWaitlistEntry
    {
        if (! in_array($entry->status, [WaitlistStatus::Waiting, WaitlistStatus::Reserved], true)) {
            throw DomainException::make('WAITLIST_CLOSED', __('whatsapp_slots.admin.not_open'), 409);
        }

        return CurrentWorkspace::bypass(function () use ($entry, $reason, $byAdmin): WhatsappWaitlistEntry {
            $from = $entry->status->value;
            $entry->forceFill(['status' => WaitlistStatus::Cancelled, 'cancelled_at' => now(), 'reserved_until' => null])->save();

            Audit::record($byAdmin ? 'admin.whatsapp_waitlist_cancelled' : 'whatsapp.waitlist_left', $entry, ['from' => $from],
                reason: $reason, actor: $byAdmin ? ActorType::PlatformAdmin : null, workspaceId: $entry->workspace_id);

            return $entry;
        });
    }
}
