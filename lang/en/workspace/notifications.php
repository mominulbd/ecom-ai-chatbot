<?php

declare(strict_types=1);

return [
    'title' => 'Notifications',
    'description' => 'Handoffs, new orders, channel problems and team updates.',
    'mark_all_read' => 'Mark all as read',
    'view_all' => 'See all notifications',
    'settings' => 'Notification settings',
    'unread_count' => ':count unread',
    'filters' => [
        'all' => 'All',
        'unread' => 'Unread',
        'handoff' => 'Handoffs',
        'order' => 'Orders',
        'channel_reauth' => 'Channels',
        'invite_accepted' => 'Team',
    ],
    'groups' => [
        'today' => 'Today',
        'yesterday' => 'Yesterday',
        'earlier' => 'Earlier',
    ],
    'kinds' => [
        'handoff' => 'Handoff',
        'order' => 'Order',
        'channel_reauth' => 'Channel',
        'invite_accepted' => 'Team',
    ],
    'messages' => [
        'handoff' => [
            'title' => ':name needs a human',
            'body' => 'The AI handed this chat over to your team. Reply before the customer leaves.',
        ],
        'channel_reauth' => [
            'title' => ':channel needs to be reconnected',
            'body' => 'Meta access expired, so messages can’t be sent or received. Reconnect the channel.',
        ],
        'order' => [
            'title' => 'New order #:number — :total',
            'body' => ':name placed an order.',
        ],
        'invite_accepted' => [
            'title' => ':name joined your team',
            'body' => 'They accepted the invitation as :role.',
        ],
    ],
    'actions' => [
        'open_chat' => 'Open chat',
        'reconnect' => 'Reconnect',
        'connect' => 'Connect',
    ],
    'new_badge' => ':count new',
    'mark_read' => 'Mark as read',
    'open' => 'Open',
    'load_more' => 'Load more',
    'empty' => [
        'title' => 'You’re all caught up',
        'description' => 'New handoffs, orders and channel alerts will appear here.',
        'unread_title' => 'No unread notifications',
    ],
    'error' => [
        'title' => 'Couldn’t load notifications',
        'description' => 'Please check your connection and try again.',
        'retry' => 'Try again',
    ],
    'toasts' => [
        'all_read' => 'All notifications marked as read',
    ],
];
