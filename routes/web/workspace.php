<?php

declare(strict_types=1);

/*
| Workspace web routes. Owned by the workspace feature agent.
| Auto-loaded by routes/web.php inside middleware [auth, verified, workspace].
| The feature is split per area into routes/web/workspace/*.php (dashboard, team, settings, tutorials,
| notifications). Routes that must run without a workspace use ->withoutMiddleware('workspace').
*/

foreach (glob(__DIR__.'/workspace/*.php') ?: [] as $file) {
    require $file;
}
