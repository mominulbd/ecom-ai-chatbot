<?php

declare(strict_types=1);

namespace App\Notifications\WhatsappSlots;

use App\Models\Workspace;

/** An admin reserved a WhatsApp onboarding slot for the workspace (time-boxed). */
final class WhatsappSlotReserved extends WhatsappSlotNotification
{
    public function __construct(Workspace $workspace, public readonly int $hours, public readonly string $reservedUntil)
    {
        parent::__construct($workspace);
    }

    public function titleKey(): string
    {
        return 'whatsapp_slots.notifications.reserved.title';
    }

    public function bodyKey(): string
    {
        return 'whatsapp_slots.notifications.reserved.body';
    }

    public function params(): array
    {
        return ['hours' => $this->hours];
    }

    public function meta(): array
    {
        return ['reserved_until' => $this->reservedUntil];
    }
}
