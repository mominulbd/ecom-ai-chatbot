<?php

declare(strict_types=1);

namespace App\Events\Channels;

use Illuminate\Foundation\Events\Dispatchable;

/**
 * Fired by the channel webhook handler (CHANNELS) when a customer taps the order-confirmation button.
 * Created by COMMERCE per the shared contract; CHANNELS owns and may extend it.
 */
class OrderConfirmationPostback
{
    use Dispatchable;

    public function __construct(
        public string $orderId,
        public string $contactId,
        public string $workspaceId,
        /** Thread the button was tapped in (added by CHANNELS, optional). Only ORDER_CONFIRM: payloads fire this. */
        public ?string $conversationId = null,
    ) {}
}
