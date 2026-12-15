<?php

declare(strict_types=1);

namespace App\Actions\Channels\WhatsappSlots;

use App\Enums\ActorType;
use App\Enums\Channels\WaitlistStatus;
use App\Exceptions\DomainException;
use App\Models\WhatsappWaitlistEntry;
use App\Services\Channels\WhatsAppSlots;
use App\Support\Audit;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\DB;

/**
 * Reorder the waitlist: swap an entry with its neighbour (`up` / `down`) inside the same priority group.
 * Crossing priority groups needs a priority override instead. Requires a reason. Audited.
 */
final class MoveWaitlistEntry
{
    public function __construct(private readonly WhatsAppSlots $slots) {}

    public function handle(WhatsappWaitlistEntry $entry, string $direction, string $reason): WhatsappWaitlistEntry
    {
        if (! in_array($entry->status, [WaitlistStatus::Waiting, WaitlistStatus::Reserved], true)) {
            throw DomainException::make('WAITLIST_CLOSED', __('whatsapp_slots.admin.not_open'), 409);
        }

        return CurrentWorkspace::bypass(fn (): WhatsappWaitlistEntry => DB::transaction(function () use ($entry, $direction, $reason): WhatsappWaitlistEntry {
            $queue = $this->slots->queue()->values();
            $index = $queue->search(fn (WhatsappWaitlistEntry $e): bool => $e->id === $entry->id);
            $neighbour = $index === false ? null : $queue->get($direction === 'up' ? $index - 1 : $index + 1);

            if ($neighbour === null) {
                return $entry;
            }

            if ($neighbour->effectivePriority() !== $entry->effectivePriority()) {
                throw DomainException::make('CANNOT_MOVE', __('whatsapp_slots.admin.cannot_move'), 409);
            }

            $mine = $entry->sort_key;
            $theirs = $neighbour->sort_key;
            if ($mine === $theirs) {
                $theirs += $direction === 'up' ? -1 : 1;
            }
            $entry->forceFill(['sort_key' => $theirs])->save();
            $neighbour->forceFill(['sort_key' => $mine])->save();

            Audit::record('admin.whatsapp_waitlist_moved', $entry, [
                'direction' => $direction,
                'from' => $index + 1,
                'to' => $direction === 'up' ? $index : $index + 2,
                'swapped_with' => $neighbour->workspace_id,
            ], reason: $reason, actor: ActorType::PlatformAdmin, workspaceId: $entry->workspace_id);

            return $entry;
        }));
    }
}
