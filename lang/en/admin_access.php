<?php

declare(strict_types=1);

/*
| Admin console roles & permissions (English-only internal console; no bn group on purpose,
| the translator falls back to en).
*/

return [
    'denied_toast' => 'Your admin role cannot do this in :module.',
    'this_page' => 'this page',
    'impersonation_write_forbidden' => 'Write access requires the Super Admin role.',

    'forbidden' => [
        'meta_title' => 'Permission denied',
        'title_fallback' => 'Restricted page',
        'locked_title' => ':module is hidden for your role',
        'locked_title_edit' => 'Changing :module is not allowed for your role',
        'locked_title_generic' => 'This page is hidden for your role',
        'locked_body' => ':module needs :roles. Your role: :role.',
        'locked_body_generic' => 'Only :roles can open it. Your role: :role.',
        'request_access' => 'Request access',
        'request_access_toast' => 'Ask a Super Admin to change your role in Admin users & roles.',
        'back' => 'Back to overview',
        'your_access' => 'What you can open',
        'your_access_hint' => 'Modules your :role role can use',
        'empty_access' => 'Your role has no modules yet.',
        'levels' => [
            'none' => 'None',
            'view' => 'View',
            'edit' => 'Edit',
            'approve' => 'Approve',
        ],
        'or' => 'or',
        'no_role' => 'none',
    ],
];
