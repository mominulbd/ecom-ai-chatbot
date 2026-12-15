<?php

declare(strict_types=1);

namespace App\Actions\Channels\WhatsappSlots;

use App\Enums\ActorType;
use App\Enums\Channels\WaitlistStatus;
use App\Models\WhatsappWaitlistEntry;
use App\Notifications\WhatsappSlots\WhatsappWaitlistUpdate;
use App\Services\Channels\WhatsAppSlots;
use App\Support\Audit;
use App\Support\Tenancy\CurrentWorkspace;

/** "Notify all": tell every waiting merchant its current position (in-app + email). Audited. */
final class NotifyWhatsappWaitlist
{
    public function __construct(private readonly WhatsAppSlots $slots) {}

    public function handle(): int
    {
        return CurrentWorkspace::bypass(function (): int {
            $sent = 0;
            $position = 0;
            foreach ($this->slots->queue()->load('workspace') as $entry) {
                /** @var WhatsappWaitlistEntry $entry */
                $position++;
                if ($entry->status !== WaitlistStatus::Waiting) {
                    continue;
                }
                (new WhatsappWaitlistUpdate($entry->workspace, $position))->send();
                $entry->forceFill(['notified_at' => now()])->save();
                $sent++;
            }

            Audit::record('admin.whatsapp_waitlist_notified', null, ['count' => $sent], actor: ActorType::PlatformAdmin);

            return $sent;
        });
    }
}
