<?php

declare(strict_types=1);

// Admin console · channel health actions + the tenant-facing "channel needs attention" notification.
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
            'title' => 'Your :type channel needs attention: reconnect',
            'body' => ':channel was disconnected from Ecom AI Chat (its access was revoked or the password changed). New messages are not arriving. Open Channels and reconnect it: it takes one minute.',
        ],
        'attention' => [
            'title' => 'Your :type channel needs attention',
            'body' => 'Our support team found a problem with :channel. Open Channels and reconnect it so customer messages keep arriving.',
        ],
    ],

    'mail' => [
        'greeting' => 'Hello :name,',
        'why' => 'Until it is fixed, the AI assistant cannot reply to customers on this channel.',
        'action' => 'Open Channels',
        'salutation' => 'Ecom AI Chat support',
    ],
];
