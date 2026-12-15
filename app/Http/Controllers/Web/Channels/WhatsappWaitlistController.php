<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Channels;

use App\Actions\Channels\WhatsappSlots\CancelWaitlistEntry;
use App\Exceptions\DomainException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Channels\ChannelRequest;
use App\Http\Requests\Channels\WhatsappSlots\JoinWhatsappWaitlistRequest;
use App\Http\Resources\Channels\WhatsappSlotStatusResource;
use App\Services\Channels\WhatsAppSlots;
use App\Support\Tenancy\CurrentWorkspace;

/**
 * WhatsApp onboarding slot gate for the connect flow (Figma 34:140327 "Waitlisted"). JSON endpoints used by the
 * WhatsApp signup dialog before it opens Meta's Embedded Signup popup.
 */
class WhatsappWaitlistController extends Controller
{
    /** Slot status for the current workspace: can it start Embedded Signup, or its waitlist place. */
    public function show(ChannelRequest $request, WhatsAppSlots $slots): WhatsappSlotStatusResource
    {
        return new WhatsappSlotStatusResource($slots->statusFor(CurrentWorkspace::get()));
    }

    /** Join the waitlist (idempotent). */
    public function store(JoinWhatsappWaitlistRequest $request, WhatsAppSlots $slots): WhatsappSlotStatusResource
    {
        $workspace = CurrentWorkspace::get();
        $slots->join($workspace, $request->user(), $request->validated('note'));

        return (new WhatsappSlotStatusResource($slots->statusFor($workspace)))->additional(['message' => __('whatsapp_slots.joined')]);
    }

    /** Leave the waitlist (releases a held reservation too). */
    public function destroy(ChannelRequest $request, WhatsAppSlots $slots, CancelWaitlistEntry $cancel): WhatsappSlotStatusResource
    {
        $workspace = CurrentWorkspace::get();
        $entry = $slots->openEntry($workspace) ?? throw DomainException::make('NOT_ON_WAITLIST', __('whatsapp_slots.errors.not_on_waitlist'), 404);
        $cancel->handle($entry, null, byAdmin: false);

        return (new WhatsappSlotStatusResource($slots->statusFor($workspace)))->additional(['message' => __('whatsapp_slots.left')]);
    }
}
