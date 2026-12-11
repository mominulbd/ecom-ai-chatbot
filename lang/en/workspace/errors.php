<?php

declare(strict_types=1);

// Generic error pages (Figma 17 Flow C: 403 34:133937, 404 34:134244, 500 34:134576, maintenance 34:134638).

return [
    'code' => 'Error ID',
    'brand_home' => 'Ecom AI Chat home',
    'go_home' => 'Back to home',
    'go_back' => 'Go back',
    'retry' => 'Try again',
    'status_page' => 'View status page',
    'contact' => 'Contact support',
    'quick_links' => 'Where you can go',
    'links' => [
        'inbox' => [
            'title' => 'Inbox',
            'body' => 'Customer chats',
        ],
        'orders' => [
            'title' => 'Orders',
            'body' => 'All orders',
        ],
        'tutorials' => [
            'title' => 'Tutorials',
            'body' => 'Bangla videos',
        ],
        'support' => [
            'title' => 'Support',
            'body' => 'Write to us',
        ],
    ],
    '403' => [
        'title' => 'You don\'t have permission to view this page',
        'description' => 'Only members with certain roles can see this page. If you need it, ask the workspace owner or an admin for access.',
        'action' => 'Back to inbox',
    ],
    '404' => [
        'title' => 'Page not found',
        'description' => 'This page doesn\'t exist or has been removed. If the link was wrong, find what you need below.',
    ],
    '419' => [
        'title' => 'This page has expired',
        'description' => 'Nothing happened for a while, so the page needs a refresh for your security.',
    ],
    '429' => [
        'title' => 'Slow down a little',
        'description' => 'Too many requests in a short time. Please try again in a minute.',
    ],
    '500' => [
        'title' => 'Something went wrong on our side',
        'description' => 'The page couldn\'t load. Our team has been notified automatically. Please try again in a moment.',
        'safe_title' => 'Your chats and orders are safe',
        'safe_body' => 'The AI keeps answering customers — only this page didn\'t load.',
    ],
    '503' => [
        'title' => 'Scheduled maintenance in progress',
        'description' => 'We\'re doing some work to improve the service. The dashboard is closed for now, but the AI is still answering customers.',
        'items' => [
            'ai' => 'AI replies and automations — on',
            'orders' => 'New orders are being saved — they will show later',
            'dashboard' => 'Dashboard, reports and exports — paused',
        ],
        'refresh' => 'Check again',
    ],
];
