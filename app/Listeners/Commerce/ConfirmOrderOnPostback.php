<?php

declare(strict_types=1);

namespace App\Listeners\Commerce;

use App\Actions\Commerce\ConfirmOrderFromPostback;
use App\Events\Channels\OrderConfirmationPostback;
use App\Models\Contact;
use App\Support\Tenancy\CurrentWorkspace;

/** Confirms the order when the customer taps the confirmation button (auto-discovered listener). */
class ConfirmOrderOnPostback
{
    public function __construct(private ConfirmOrderFromPostback $confirm) {}

    public function handle(OrderConfirmationPostback $event): void
    {
        CurrentWorkspace::runAs($event->workspaceId, function () use ($event): void {
            $contact = Contact::query()->find($event->contactId);
            if ($contact) {
                $this->confirm->handle($event->orderId, $contact);
            }
        });
    }
}
