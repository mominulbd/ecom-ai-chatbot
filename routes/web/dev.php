<?php

declare(strict_types=1);

use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Local-only developer pages (frontend core)
|--------------------------------------------------------------------------
| Loaded inside the [auth, verified, workspace] group by routes/web.php.
| Never registered outside APP_ENV=local.
*/

if (app()->isLocal()) {
    Route::inertia('dev/kitchen-sink', 'dev/kitchen-sink')->name('dev.kitchen-sink');
}
