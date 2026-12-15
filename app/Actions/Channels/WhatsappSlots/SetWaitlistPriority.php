<?php

declare(strict_types=1);

namespace App\Actions\Channels\WhatsappSlots;

use App\Enums\ActorType;
use App\Enums\Channels\WaitlistPriority;
use App\Enums\Channels\WaitlistStatus;
use App\Exceptions\DomainException;
use App\Models\WhatsappWaitlistEntry;
use App\Support\Audit;
use App\Support\Tenancy\CurrentWorkspace;

/** Override (or clear, with null) the derived paid > pilot > trial priority of a waitlist entry. Audited. */
final class SetWaitlistPriority
{
    public function handle(WhatsappWaitlistEntry $entry, ?WaitlistPriority $priority, string $reason): WhatsappWaitlistEntry
    {
        if (! in_array($entry->status, [WaitlistStatus::Waiting, WaitlistStatus::Reserved], true)) {
            throw DomainException::make('WAITLIST_CLOSED', __('whatsapp_slots.admin.not_open'), 409);
        }

        return CurrentWorkspace::bypass(function () use ($entry, $priority, $reason): WhatsappWaitlistEntry {
            $from = $entry->effectivePriority()->value;
            $entry->forceFill(['priority_override' => $priority])->save();

            Audit::record('admin.whatsapp_waitlist_priority', $entry, [
                'from' => $from,
                'to' => $entry->effectivePriority()->value,
                'override' => $priority?->value,
            ], reason: $reason, actor: ActorType::PlatformAdmin, workspaceId: $entry->workspace_id);

            return $entry;
        });
    }
}
