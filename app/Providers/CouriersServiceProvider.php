<?php

declare(strict_types=1);

namespace App\Providers;

use App\Http\Controllers\Web\Couriers\CourierWebhookController;
use App\Jobs\Couriers\PollConsignmentStatuses;
use App\Listeners\Couriers\AutoBookConfirmedOrder;
use App\Services\Couriers\BDCourier\BdCourierClient;
use App\Services\Couriers\CourierManager;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;

/**
 * Couriers wiring (owned by the couriers feature): gateway manager, public webhook endpoint
 * POST /webhooks/couriers/{courier} (no session/CSRF; authenticated by the per-account secret),
 * auto-book on order confirm (Commerce events) and the scheduled status poll.
 */
class CouriersServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->singleton(CourierManager::class);
        $this->app->singleton(BdCourierClient::class);
    }

    public function boot(): void
    {
        if (! $this->app->routesAreCached()) {
            Route::middleware(['api', 'throttle:600,1'])
                ->post('webhooks/couriers/{courier}', CourierWebhookController::class)
                ->name('couriers.webhook');
        }

        foreach (['App\\Events\\Commerce\\OrderUpdated', 'App\\Events\\Commerce\\OrderCreated'] as $event) {
            if (class_exists($event)) {
                Event::listen($event, [AutoBookConfirmedOrder::class, 'handle']);
            }
        }

        $this->callAfterResolving(Schedule::class, function (Schedule $schedule): void {
            $schedule->call(fn () => PollConsignmentStatuses::dispatchForAll())
                ->name('couriers:poll')->everyThirtyMinutes()->withoutOverlapping()->onOneServer();
        });
    }
}
