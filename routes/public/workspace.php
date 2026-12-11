<?php

declare(strict_types=1);

/*
| Workspace feature: routes outside the [auth, verified, workspace] feature group. Required at the end
| of routes/web.php. Split per area into routes/public/workspace/*.php:
|   pages.php        landing (`home`), privacy, terms, data-deletion info (guests)
|   onboarding.php   `onboarding` (replaces core's placeholder) — auth + verified, no workspace yet
|   invitations.php  /invite/{token} accept flow (guests and signed-in users)
*/

foreach (glob(__DIR__.'/workspace/*.php') ?: [] as $__part) {
    require $__part;
}
