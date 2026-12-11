<?php

declare(strict_types=1);

/*
| Admin console (platform super-admin). The console UI is English-only by design (Figma 19); the Bangla
| file mirrors these strings so flash toasts stay readable if an admin's locale is bn.
*/

return [
    'tenants' => [
        'suspended' => ':name is suspended.',
        'unsuspended' => ':name is active again.',
        'already_suspended' => 'This workspace is already suspended.',
        'not_suspended' => 'This workspace is not suspended.',
    ],
    'impersonation' => [
        'started' => 'Support session started for :name. Every page view is logged.',
        'ended' => 'Support session ended.',
    ],
    'webhooks' => [
        'replayed' => ':count event(s) re-queued for processing.',
        'discarded' => ':count event(s) discarded.',
    ],
    'delivery' => [
        'retried' => ':count message(s) queued for retry.',
        'not_retryable' => 'These failures are not safe to retry automatically.',
    ],
    'flags' => [
        'created' => 'Flag :key created.',
        'saved' => 'Flag :key saved.',
        'override_saved' => 'Override for :key on :name saved.',
    ],
];
