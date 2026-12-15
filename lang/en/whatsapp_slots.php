<?php

declare(strict_types=1);

/*
| WhatsApp onboarding slots: tenant waitlist (connect flow, Figma 34:140327), notifications, admin toasts.
| Keys are identical in lang/bn/whatsapp_slots.php. The `admin` group is English-only (admin console).
*/

return [
    'waitlisted' => [
        'title' => 'You are on the WhatsApp waitlist',
        'title_full' => 'This week\'s WhatsApp slots are full',
        'subtitle' => 'This week\'s Meta onboarding slots (:used/:cap) are full. We will tell you in the app and by email as soon as a slot opens.',
        'position' => 'Your position',
        'position_total' => ':count merchants waiting',
        'position_projected' => 'If you join now',
        'estimate' => 'Estimated date',
        'estimate_unknown' => 'We will let you know',
        'priority' => 'Priority',
        'priority_order' => 'Paid > Pilot > Trial',
        'step_joined' => 'Joined the waitlist',
        'step_join' => 'Join the waitlist',
        'step_join_hint' => 'Takes one tap',
        'step_reserve' => 'A slot is reserved when it opens',
        'step_reserve_hint' => 'Held for :hours hours',
        'step_signup' => 'Complete Embedded Signup',
        'step_signup_hint' => '~5 minutes',
        'meanwhile' => 'Facebook and Instagram work fully in the meantime.',
        'meanwhile_upgrade' => 'Facebook and Instagram work fully in the meantime. Upgrade to Starter to move ahead in the queue.',
        'join' => 'Join the waitlist',
        'leave' => 'Leave the waitlist',
        'upgrade' => 'Upgrade to get it sooner',
        'notification_settings' => 'Notification settings',
        'reserved' => 'A WhatsApp slot is reserved for you until :time. Connect your number before it expires.',
        'error' => 'Could not load the WhatsApp slot status. Try again.',
    ],

    'priorities' => [
        'paid' => 'Paid',
        'pilot' => 'Pilot',
        'trial' => 'Trial',
    ],

    'joined' => 'You joined the WhatsApp waitlist.',
    'left' => 'You left the WhatsApp waitlist.',

    'errors' => [
        'no_slot' => 'This week\'s WhatsApp onboarding slots are full. Join the waitlist and we will reserve a slot for you.',
        'not_on_waitlist' => 'You are not on the WhatsApp waitlist.',
    ],

    'notifications' => [
        'reserved' => [
            'title' => 'A WhatsApp slot is reserved for you',
            'body' => 'Connect your WhatsApp number within :hours hours, before the slot is released.',
        ],
        'update' => [
            'title' => 'WhatsApp waitlist update',
            'body' => 'You are #:position in the WhatsApp waitlist. We will reserve a slot for you as soon as one opens.',
        ],
        'mail' => [
            'greeting' => 'Hello :name,',
            'action' => 'Connect WhatsApp',
            'salutation' => 'Thanks, the Ecom AI Chat team',
        ],
    ],

    'admin' => [
        'reserved' => 'Slot reserved for :name until :until.',
        'released' => 'Reservation released for :name.',
        'moved' => ':name moved :direction.',
        'priority_set' => 'Priority for :name set to :priority.',
        'priority_cleared' => 'Priority override cleared for :name.',
        'cancelled' => ':name removed from the waitlist.',
        'notified' => 'Waitlist update sent to :count merchants.',
        'no_free_slot' => 'No free WhatsApp slot. The next one frees :at.',
        'no_free_slot_now' => 'No free WhatsApp slot right now.',
        'suspended' => 'This tenant is suspended. Unsuspend it before reserving a slot.',
        'not_open' => 'This waitlist entry is already closed.',
        'not_reserved' => 'This entry has no active reservation.',
        'cannot_move' => 'Cannot move past a merchant with a different priority. Change the priority instead.',
    ],
];
