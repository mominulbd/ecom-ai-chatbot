<?php

declare(strict_types=1);

// Admin console toasts stay English (the console is English-only, see lang/bn/admin.php); the tenant-facing
// notification and email below are Bangla.
return [
    'issues' => [
        'token_invalid' => 'token invalid, the owner must reconnect',
        'webhook_missing' => 'webhook subscription missing',
        'missing_permissions' => 'permissions missing',
    ],

    'toast' => [
        'rechecked_ok' => ':name re-checked: everything looks healthy.',
        'rechecked_issue' => ':name re-checked: :issue.',
        'resubscribed' => 'Webhooks re-subscribed for :name.',
        'resubscribe_reauth' => 'Meta rejected the token for :name. The channel is now marked "needs reconnect".',
        'resubscribe_failed' => 'Could not re-subscribe :name. The error is saved on the channel; try again shortly.',
        'notified' => '{0} No owner or admin to notify in :name.|{1} Notified 1 owner/admin of :name.|[2,*] Notified :count owners/admins of :name.',
        'notify_rate_limited' => ':name was already notified in the last 24 hours. You can notify again :when.',
        'bulk_recheck' => 'Re-checked :done channels. :failed failed.',
        'bulk_resubscribe' => 'Re-subscribed :done channels. :needs_reauth need a reconnect, :failed failed.',
        'bulk_notify' => 'Notified :done tenants. :skipped skipped (already notified in the last 24 h).',
    ],

    'notification' => [
        'reconnect' => [
            'title' => 'আপনার :type চ্যানেলটি আবার কানেক্ট করুন',
            'body' => ':channel আর Ecom AI Chat-এর সাথে যুক্ত নেই (অ্যাক্সেস বাতিল হয়েছে বা পাসওয়ার্ড বদলানো হয়েছে)। নতুন মেসেজ আসছে না। চ্যানেল পেজে গিয়ে আবার কানেক্ট করুন, এক মিনিটেই হয়ে যাবে।',
        ],
        'attention' => [
            'title' => 'আপনার :type চ্যানেলে একটু মনোযোগ দরকার',
            'body' => 'আমাদের সাপোর্ট টিম :channel-এ একটি সমস্যা পেয়েছে। কাস্টমারের মেসেজ যেন ঠিকমতো আসে, তাই চ্যানেল পেজে গিয়ে আবার কানেক্ট করুন।',
        ],
    ],

    'mail' => [
        'greeting' => 'আসসালামু আলাইকুম :name,',
        'why' => 'ঠিক না করা পর্যন্ত AI অ্যাসিস্ট্যান্ট এই চ্যানেলে কাস্টমারদের উত্তর দিতে পারবে না।',
        'action' => 'চ্যানেল পেজ খুলুন',
        'salutation' => 'Ecom AI Chat সাপোর্ট',
    ],
];
