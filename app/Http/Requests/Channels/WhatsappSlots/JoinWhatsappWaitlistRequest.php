<?php

declare(strict_types=1);

namespace App\Http\Requests\Channels\WhatsappSlots;

use App\Http\Requests\Channels\ChannelRequest;

/** Tenant joins / leaves the WhatsApp onboarding waitlist (owners and admins, like every connect flow). */
class JoinWhatsappWaitlistRequest extends ChannelRequest
{
    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return ['note' => ['nullable', 'string', 'max:500']];
    }
}
