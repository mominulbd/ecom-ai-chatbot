<?php

declare(strict_types=1);

namespace App\Http\Resources\Channels;

use App\Services\Channels\WhatsAppSlots;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * WhatsApp onboarding slot status for a workspace (App\Services\Channels\WhatsAppSlots::statusFor()).
 *
 * @property array<string, mixed> $resource
 */
class WhatsappSlotStatusResource extends JsonResource
{
    /**
     * @return array{can_start: bool, cap: int, used: int, free: int, next_free_at: string|null, waiting_total: int, estimated_at: string|null, priority: 'paid'|'pilot'|'trial', reserve_hours: int, entry: array{id: string, status: 'waiting'|'reserved', position: int|null, requested_at: string, reserved_until: string|null, estimated_at: string|null}|null}
     */
    public function toArray(Request $request): array
    {
        /** @var array<string, mixed> $s */
        $s = $this->resource;

        return [
            'can_start' => (bool) $s['can_start'],
            'cap' => (int) $s['cap'],
            'used' => (int) $s['used'],
            'free' => (int) $s['free'],
            'next_free_at' => $s['next_free_at'],
            'waiting_total' => (int) $s['waiting_total'],
            'estimated_at' => $s['estimated_at'],
            'priority' => $s['priority'],
            'reserve_hours' => WhatsAppSlots::DEFAULT_RESERVE_HOURS,
            'entry' => $s['entry'],
        ];
    }
}
