<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Couriers;

use App\Actions\Couriers\CourierSettingsPage;
use App\Http\Controllers\Controller;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Settings → Couriers & delivery (Figma 87:8631).
 */
class CourierSettingsPageController extends Controller
{
    public function __invoke(CourierSettingsPage $page): Response
    {
        Gate::authorize('access-workspace');

        return Inertia::render('settings/couriers', [
            'couriers' => Inertia::defer(fn () => $page->handle()),
            'canManage' => Gate::allows('manage-workspace'),
        ]);
    }
}
