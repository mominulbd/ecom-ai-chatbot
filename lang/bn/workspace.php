<?php

declare(strict_types=1);

/*
| Workspace feature strings. Each area lives in lang/<locale>/workspace/<area>.php and is exposed
| as workspace.<area>.* (e.g. workspace.team.invite). Keep bn and en keys identical.
*/

$strings = [];

foreach (glob(__DIR__.'/workspace/*.php') ?: [] as $__part) {
    $strings[basename($__part, '.php')] = require $__part;
}

return $strings;
