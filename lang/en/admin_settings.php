<?php

declare(strict_types=1);

/*
| Admin → Platform settings flash messages. The admin console is English-only (Figma 19);
| the Bangla file mirrors these so toasts stay readable for an admin whose locale is bn.
*/

return [
    'saved' => '{1} 1 setting saved.|[2,*] :count settings saved.',
    'unchanged' => 'Nothing changed: the values are the same as before.',
    'forbidden' => 'Only a Super Admin can change platform settings.',
    'unknown' => 'Unknown setting: :key.',
];
