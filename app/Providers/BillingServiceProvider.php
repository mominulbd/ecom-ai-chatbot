<?php

declare(strict_types=1);

namespace App\Providers;

use App\Actions\Billing\StartTrial;
use App\Console\Commands\Billing\RunBillingLifecycle;
use App\Models\User;
use App\Models\Workspace;
use App\Services\Billing\Entitlements;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\ServiceProvider;
use Throwable;

/**
 * Billing wiring (owned by the billing feature): Entitlements (scoped per request/job), the trial on workspace
 * creation, plan-limit gates for other domains, and the lifecycle schedule.
 *
 * Gates (current workspace unless one is passed):
 *   Gate::allows('billing.add-seat')                       seats incl. pending invitations < limit
 *   Gate::allows('billing.connect-channel', 'whatsapp')    messenger|fb_comments|instagram|whatsapp
 *   Gate::allows('billing.create-product')
 *   Gate::allows('billing.add-knowledge')
 *   Gate::allows('billing.ai-reply')                       AI quota left and the pass is not in grace
 *   Gate::allows('billing.feature', 'risk_score')          plan feature flags
 *   Gate::allows('billing.manage')                         owner/admin: view billing, checkout
 */
class BillingServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->scoped(Entitlements::class);
    }

    public function boot(): void
    {
        Workspace::created(static function (Workspace $workspace): void {
            if (! Entitlements::installed()) {
                return;
            }

            try {
                app(StartTrial::class)->handle($workspace);
            } catch (Throwable $e) {
                report($e);
            }
        });

        $this->gates();

        if ($this->app->runningInConsole()) {
            $this->commands([RunBillingLifecycle::class]);
        }

        $this->callAfterResolving(Schedule::class, function (Schedule $schedule): void {
            $schedule->command('billing:lifecycle')->hourly()->withoutOverlapping()->onOneServer();
            $schedule->command('billing:lifecycle --settle')->dailyAt('23:58')->timezone('Asia/Dhaka')->withoutOverlapping()->onOneServer();
        });
    }

    private function gates(): void
    {
        $ws = static fn (?Workspace $workspace): ?Workspace => $workspace ?? CurrentWorkspace::find();
        $check = static function (?Workspace $workspace, string $feature): bool {
            if ($workspace === null) {
                return false;
            }

            return app(Entitlements::class)->can($workspace, $feature);
        };

        Gate::define('billing.add-seat', fn (?User $user, ?Workspace $workspace = null) => $check($ws($workspace), 'add_seat'));
        Gate::define('billing.connect-channel', fn (?User $user, string $type, ?Workspace $workspace = null) => $check($ws($workspace), 'connect_channel:'.$type));
        Gate::define('billing.create-product', fn (?User $user, ?Workspace $workspace = null) => $check($ws($workspace), 'create_product'));
        Gate::define('billing.add-knowledge', fn (?User $user, ?Workspace $workspace = null) => $check($ws($workspace), 'add_knowledge'));
        Gate::define('billing.ai-reply', fn (?User $user, ?Workspace $workspace = null) => $check($ws($workspace), 'ai_reply'));
        Gate::define('billing.feature', fn (?User $user, string $feature, ?Workspace $workspace = null) => $check($ws($workspace), $feature));
        Gate::define('billing.manage', fn (User $user, ?Workspace $workspace = null) => Gate::forUser($user)->allows('manage-workspace', $workspace ? [$workspace] : []));
    }
}
