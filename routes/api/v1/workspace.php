<?php

declare(strict_types=1);

/*
| Workspace API routes. Owned by the workspace feature agent.
| Auto-loaded by routes/api.php: prefix /api/v1, names "api.v1.", middleware [auth:sanctum, workspace].
| Split per area into routes/api/v1/workspace/*.php. Names: api.v1.workspace.*.
| Routes that must work before the user has a workspace use ->withoutMiddleware('workspace').
*/

foreach (glob(__DIR__.'/workspace/*.php') ?: [] as $file) {
    require $file;
}
