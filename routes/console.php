<?php

use App\Jobs\TikTok\RefreshTikTokTokens;
use App\Services\Platform\SchedulerHeartbeat;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Analytics (additive): daily rollups of finished days. See app/Console/Commands/AnalyticsRollup.php.
Schedule::command('analytics:rollup --days=2')->hourly()->withoutOverlapping();
Schedule::command('analytics:rollup --days=7')->dailyAt('03:30')->timezone('Asia/Dhaka')->withoutOverlapping();

// TikTok (additive): renew 24 h TikTok access tokens and reconcile missed comment webhooks. See docs/dev/TIKTOK.md.
Schedule::job(new RefreshTikTokTokens)->hourly()->withoutOverlapping();
Schedule::command('tiktok:sync-comments')->everyThirtyMinutes()->withoutOverlapping();

// Channels (additive): hourly Meta channel health sweep (token, webhook re-subscribe). See app/Console/Commands/ChannelsHealth.php.
Schedule::command('channels:health')->hourly()->withoutOverlapping();

// System health (additive): scheduler heartbeat + one health sample per service every minute. See app/Services/Platform/SchedulerHeartbeat.php.
Schedule::call(SchedulerHeartbeat::class)->everyMinute()->name('system-health:heartbeat')->withoutOverlapping();
