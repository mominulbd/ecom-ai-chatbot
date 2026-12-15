<?php

declare(strict_types=1);

/*
| WhatsApp onboarding slots: tenant waitlist (connect flow, Figma 34:140327), notifications, admin toasts.
| Keys are identical in lang/en/whatsapp_slots.php. The `admin` group is English-only (admin console).
*/

return [
    'waitlisted' => [
        'title' => 'আপনি WhatsApp ওয়েটলিস্টে আছেন',
        'title_full' => 'এই সপ্তাহের WhatsApp স্লট পূর্ণ',
        'subtitle' => 'এই সপ্তাহের Meta অনবোর্ডিং স্লট (:used/:cap) পূর্ণ। স্লট খুললেই অ্যাপে ও ইমেইলে জানাব।',
        'position' => 'আপনার অবস্থান',
        'position_total' => 'মোট :count জন অপেক্ষায়',
        'position_projected' => 'এখন যোগ দিলে',
        'estimate' => 'আনুমানিক তারিখ',
        'estimate_unknown' => 'আমরা জানাব',
        'priority' => 'অগ্রাধিকার',
        'priority_order' => 'পেইড > পাইলট > ট্রায়াল',
        'step_joined' => 'ওয়েটলিস্টে যোগ হয়েছে',
        'step_join' => 'ওয়েটলিস্টে যোগ দিন',
        'step_join_hint' => 'এক ক্লিকেই',
        'step_reserve' => 'স্লট খুললে রিজার্ভ হবে',
        'step_reserve_hint' => ':hours ঘণ্টা ধরে রাখা হবে',
        'step_signup' => 'Embedded Signup সম্পন্ন করুন',
        'step_signup_hint' => '~৫ মিনিট',
        'meanwhile' => 'এর মধ্যে Facebook আর Instagram পুরোপুরি কাজ করছে।',
        'meanwhile_upgrade' => 'এর মধ্যে Facebook আর Instagram পুরোপুরি কাজ করছে। Starter-এ আপগ্রেড করলে আগের সারিতে চলে যাবেন।',
        'join' => 'ওয়েটলিস্টে যোগ দিন',
        'leave' => 'ওয়েটলিস্ট থেকে সরে যান',
        'upgrade' => 'আপগ্রেড করে আগে পান',
        'notification_settings' => 'নোটিফিকেশন সেটিংস',
        'reserved' => ':time পর্যন্ত আপনার জন্য একটি WhatsApp স্লট রিজার্ভ করা আছে। মেয়াদ শেষের আগে নম্বর যুক্ত করুন।',
        'error' => 'WhatsApp স্লটের অবস্থা আনা যায়নি। আবার চেষ্টা করুন।',
    ],

    'priorities' => [
        'paid' => 'পেইড',
        'pilot' => 'পাইলট',
        'trial' => 'ট্রায়াল',
    ],

    'joined' => 'আপনি WhatsApp ওয়েটলিস্টে যোগ দিয়েছেন।',
    'left' => 'আপনি WhatsApp ওয়েটলিস্ট থেকে সরে গেছেন।',

    'errors' => [
        'no_slot' => 'এই সপ্তাহের WhatsApp অনবোর্ডিং স্লট পূর্ণ। ওয়েটলিস্টে যোগ দিন, স্লট খুললে আপনার জন্য রিজার্ভ করব।',
        'not_on_waitlist' => 'আপনি WhatsApp ওয়েটলিস্টে নেই।',
    ],

    'notifications' => [
        'reserved' => [
            'title' => 'আপনার জন্য একটি WhatsApp স্লট রিজার্ভ করা হয়েছে',
            'body' => 'স্লট ছেড়ে দেওয়ার আগে :hours ঘণ্টার মধ্যে আপনার WhatsApp নম্বর যুক্ত করুন।',
        ],
        'update' => [
            'title' => 'WhatsApp ওয়েটলিস্ট আপডেট',
            'body' => 'WhatsApp ওয়েটলিস্টে আপনি #:position নম্বরে আছেন। স্লট খুললেই আপনার জন্য রিজার্ভ করব।',
        ],
        'mail' => [
            'greeting' => 'হ্যালো :name,',
            'action' => 'WhatsApp যুক্ত করুন',
            'salutation' => 'ধন্যবাদ, Ecom AI Chat টিম',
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
