<?php

declare(strict_types=1);

namespace App\Notifications\WhatsappSlots;

use App\Models\Workspace;

/** "You are #N in the WhatsApp waitlist" (admin "Notify all"). */
final class WhatsappWaitlistUpdate extends WhatsappSlotNotification
{
    public function __construct(Workspace $workspace, public readonly int $position)
    {
        parent::__construct($workspace);
    }

    public function titleKey(): string
    {
        return 'whatsapp_slots.notifications.update.title';
    }

    public function bodyKey(): string
    {
        return 'whatsapp_slots.notifications.update.body';
    }

    public function params(): array
    {
        return ['position' => $this->position];
    }
}
