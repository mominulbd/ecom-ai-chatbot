<?php

declare(strict_types=1);

namespace App\Services\Platform;

use App\Enums\AiProvider;
use App\Enums\Platform\HealthStatus;
use App\Services\Workspace\AdminStats;
use Carbon\CarbonImmutable;
use Closure;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Redis;
use Illuminate\Support\Str;
use Laravel\Horizon\Contracts\MasterSupervisorRepository;
use Laravel\Horizon\WaitTimeCalculator;
use Throwable;

/**
 * Native system health checks for Admin → System health (spec §6.3 #20, Figma 37:48872 / 37:49542).
 *
 * Every check is time-limited (socket/HTTP timeouts, Postgres statement_timeout) and never throws:
 * a failing check is reported as `broken` (or `unknown`) with a short reason. The whole snapshot is
 * cached for config('system_health.cache_seconds') (30 s). Aggregates only, never message content.
 *
 * @phpstan-type Check array{key: string, name: string, status: string, metric: string, detail: string, value: float|null}
 */
final class SystemHealth
{
    public const string CACHE_KEY = 'system-health:snapshot';

    public const string SERIES_KEY = 'system-health:series';

    /** Order of the "Platform services" grid. */
    public const array SERVICES = [
        'web' => 'API & dashboard',
        'webhooks' => 'Webhook ingest',
        'ai_replies' => 'AI reply workers',
        'outbound' => 'Outbound send queue',
        'database' => 'Postgres primary',
        'redis' => 'Redis / queues',
        'horizon' => 'Horizon workers',
        'scheduler' => 'Scheduler',
        'reverb' => 'Realtime (Reverb)',
        'ssr' => 'SSR renderer',
        'stt' => 'Bangla STT',
    ];

    private ?bool $redisReachable = null;

    /**
     * Cached snapshot (30 s). Pass $refresh to recompute (scheduler heartbeat, "Refresh" button).
     *
     * @return array<string, mixed>
     */
    public function snapshot(bool $refresh = false): array
    {
        $ttl = (int) config('system_health.cache_seconds', 30);

        try {
            if ($refresh) {
                Cache::forget(self::CACHE_KEY);
            }

            /** @var array<string, mixed> */
            return Cache::remember(self::CACHE_KEY, $ttl, fn (): array => $this->run());
        } catch (Throwable) {
            // The cache store itself is down (Redis): still show a live page.
            return $this->run();
        }
    }

    public static function flush(): void
    {
        try {
            Cache::forget(self::CACHE_KEY);
        } catch (Throwable) {
            // Cache unavailable: nothing to flush.
        }
    }

    /**
     * Run every check now (uncached).
     *
     * @return array<string, mixed>
     */
    public function run(): array
    {
        return AdminStats::platform(function (): array {
            $queues = $this->guardArray(fn (): array => $this->queues(), []);
            $providers = $this->guardArray(fn (): array => $this->llmProviders(), ['providers' => [], 'fallback' => null]);
            $messaging = $this->guardArray(fn (): array => $this->outboundByChannel(), []);

            $services = [
                $this->guard('web', fn (): array => $this->web()),
                $this->guard('webhooks', fn (): array => $this->webhooks($queues)),
                $this->guard('ai_replies', fn (): array => $this->aiReplies()),
                $this->guard('outbound', fn (): array => $this->outboundQueue($queues)),
                $this->guard('database', fn (): array => $this->database()),
                $this->guard('redis', fn (): array => $this->redis()),
                $this->guard('horizon', fn (): array => $this->horizon()),
                $this->guard('scheduler', fn (): array => $this->scheduler()),
                $this->guard('reverb', fn (): array => $this->reverb()),
                $this->guard('ssr', fn (): array => $this->ssr()),
                $this->guard('stt', fn (): array => $this->stt()),
            ];

            $dependencies = [
                ...$this->metaDependencies($messaging),
                ...array_map(fn (array $p): array => [
                    'key' => 'llm_'.$p['key'],
                    'name' => $p['name'],
                    'status' => $p['status'],
                    'detail' => $p['detail'],
                ], $providers['providers']),
                ...$this->guardArray(fn (): array => $this->paymentGateways(), []),
            ];

            $overall = HealthStatus::Healthy;
            foreach ($services as $service) {
                $status = HealthStatus::from($service['status']);
                $overall = $status === HealthStatus::Unknown ? $overall : $overall->worst($status);
            }

            return [
                'checked_at' => now()->toIso8601String(),
                'overall' => $overall->value,
                'services' => $services,
                'queues' => $queues,
                'providers' => $providers['providers'],
                'fallback' => $providers['fallback'],
                'dependencies' => $dependencies,
            ];
        });
    }

    /* ------------------------------------------------------------------ Checks */

    /**
     * @return array<string, mixed>
     */
    private function web(): array
    {
        $start = defined('LARAVEL_START') ? (float) LARAVEL_START : (float) ($_SERVER['REQUEST_TIME_FLOAT'] ?? microtime(true));
        $ms = (int) round((microtime(true) - $start) * 1000);

        return [
            'status' => HealthStatus::Healthy,
            'metric' => $ms.' ms',
            'detail' => 'App '.app()->environment().' · PHP '.PHP_MAJOR_VERSION.'.'.PHP_MINOR_VERSION,
            'value' => $ms,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function database(): array
    {
        $started = hrtime(true);
        DB::select('select 1');
        $latency = (hrtime(true) - $started) / 1e6;

        $connections = null;
        $max = null;
        if (DB::connection()->getDriverName() === 'pgsql') {
            $connections = (int) $this->timed(fn () => DB::scalar('select count(*) from pg_stat_activity where datname = current_database()'));
            $max = (int) $this->timed(fn () => DB::scalar("select setting::int from pg_settings where name = 'max_connections'"));
        }

        $pct = $max ? $connections / $max * 100 : 0;
        $status = $this->threshold('db_latency_ms', $latency)->worst($this->threshold('db_connections_pct', $pct));

        return [
            'status' => $status,
            'metric' => $this->ms($latency),
            'detail' => $connections === null ? 'select 1 latency' : "{$connections} / {$max} connections",
            'value' => round($latency, 1),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function redis(): array
    {
        if (! $this->redisReachable()) {
            return ['status' => HealthStatus::Broken, 'metric' => 'Unreachable', 'detail' => 'No TCP connection to '.$this->redisTarget(), 'value' => null];
        }

        $started = hrtime(true);
        Redis::connection()->command('ping');
        $ping = (hrtime(true) - $started) / 1e6;

        $info = Redis::connection()->command('info', ['memory']);
        $info = is_array($info) ? ($info['Memory'] ?? $info) : [];
        $used = (int) ($info['used_memory'] ?? 0);
        $max = (int) ($info['maxmemory'] ?? 0);

        $pct = $max > 0 ? $used / $max * 100 : null;
        $status = $pct === null ? HealthStatus::Healthy : $this->threshold('redis_memory_pct', $pct);

        return [
            'status' => $status,
            'metric' => $pct === null ? 'mem '.$this->bytes($used) : 'mem '.round($pct).'%',
            'detail' => 'ping '.$this->ms($ping).($pct !== null ? ' · '.$this->bytes($used).' used' : ''),
            'value' => $pct ?? round($used / 1048576, 1),
        ];
    }

    /**
     * Per queue: depth, Horizon wait (time to clear), failed jobs in the last 1 h / 24 h.
     *
     * @return list<array<string, mixed>>
     */
    private function queues(): array
    {
        /** @var list<string> $names */
        $names = config('system_health.queues', []);
        $connection = (string) config('queue.default');
        $usesRedis = config("queue.connections.{$connection}.driver") === 'redis';
        $canMeasure = ! $usesRedis || $this->redisReachable();

        $waits = [];
        if ($usesRedis && $canMeasure) {
            try {
                $waits = app(WaitTimeCalculator::class)->calculate();
            } catch (Throwable) {
                $waits = [];
            }
        }

        $failed = $this->failedJobs();

        $rows = [];
        foreach ($names as $name) {
            $depth = null;
            if ($canMeasure) {
                try {
                    $depth = Queue::connection($connection)->size($name);
                } catch (Throwable) {
                    $depth = null;
                }
            }

            $wait = isset($waits["{$connection}:{$name}"]) ? (int) $waits["{$connection}:{$name}"] : null;
            $f1 = $failed[$name]['h1'] ?? 0;
            $f24 = $failed[$name]['h24'] ?? 0;

            $status = $depth === null
                ? HealthStatus::Unknown
                : $this->threshold('queue_depth', $depth)->worst($this->threshold('queue_wait_seconds', $wait ?? 0));
            if ($f1 > 0) {
                $status = $status->worst(HealthStatus::Degraded);
            }

            $rows[] = [
                'name' => $name,
                'status' => $status->value,
                'depth' => $depth,
                'wait_seconds' => $wait,
                'failed_1h' => $f1,
                'failed_24h' => $f24,
            ];
        }

        return $rows;
    }

    /**
     * @return array<string, array{h1: int, h24: int}>
     */
    private function failedJobs(): array
    {
        $table = (string) config('queue.failed.table', 'failed_jobs');
        $hourAgo = now()->subHour();

        try {
            $rows = $this->timed(fn () => DB::table($table)
                ->where('failed_at', '>=', now()->subDay())
                ->groupBy('queue')
                ->selectRaw('queue, count(*) as h24, sum(case when failed_at >= ? then 1 else 0 end) as h1', [$hourAgo])
                ->get());
        } catch (Throwable) {
            return [];
        }

        $out = [];
        foreach ($rows as $row) {
            $out[(string) $row->queue] = ['h1' => (int) $row->h1, 'h24' => (int) $row->h24];
        }

        return $out;
    }

    /**
     * @param  list<array<string, mixed>>  $queues
     * @return array<string, mixed>
     */
    private function webhooks(array $queues): array
    {
        $oldest = $this->timed(fn () => DB::table('webhook_events')
            ->whereIn('status', ['received', 'processing'])
            ->where('received_at', '>=', now()->subDay())
            ->min('received_at'));
        $failed = (int) $this->timed(fn () => DB::table('webhook_events')
            ->where('status', 'failed')->where('received_at', '>=', now()->subHour())->count());

        $queue = collect($queues)->firstWhere('name', 'webhooks');
        $pendingAge = $oldest ? max(0, now()->getTimestamp() - CarbonImmutable::parse((string) $oldest)->getTimestamp()) : 0;
        $lag = max($pendingAge, (int) ($queue['wait_seconds'] ?? 0));

        $status = $this->threshold('webhook_lag_seconds', $lag);
        if ($failed > 0) {
            $status = $status->worst(HealthStatus::Degraded);
        }

        return [
            'status' => $status,
            'metric' => $this->duration($lag).' lag',
            'detail' => $failed > 0 ? "{$failed} failed in the last hour" : 'No failed events in the last hour',
            'value' => $lag,
        ];
    }

    /**
     * @param  list<array<string, mixed>>  $queues
     * @return array<string, mixed>
     */
    private function outboundQueue(array $queues): array
    {
        $queue = collect($queues)->firstWhere('name', 'outbound');
        if ($queue === null || $queue['depth'] === null) {
            return ['status' => HealthStatus::Unknown, 'metric' => '—', 'detail' => 'Queue size unavailable', 'value' => null];
        }

        $wait = $queue['wait_seconds'];

        return [
            'status' => HealthStatus::from($queue['status']),
            'metric' => number_format((int) $queue['depth']).' queued',
            'detail' => ($wait === null ? 'wait —' : 'wait '.$this->duration((int) $wait)).' · '.$queue['failed_1h'].' failed 1 h',
            'value' => (int) $queue['depth'],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function horizon(): array
    {
        if (! $this->redisReachable()) {
            return ['status' => HealthStatus::Unknown, 'metric' => 'Unknown', 'detail' => 'Redis unreachable', 'value' => null];
        }

        $masters = collect(app(MasterSupervisorRepository::class)->all());
        if ($masters->isEmpty()) {
            return ['status' => HealthStatus::Broken, 'metric' => 'Inactive', 'detail' => 'No Horizon master supervisor running', 'value' => 0];
        }

        $paused = $masters->contains(fn ($m): bool => ($m->status ?? '') === 'paused');
        $supervisors = $masters->sum(fn ($m): int => count((array) ($m->supervisors ?? [])));

        return [
            'status' => $paused ? HealthStatus::Degraded : HealthStatus::Healthy,
            'metric' => $paused ? 'Paused' : 'Running',
            'detail' => $masters->count().' master · '.$supervisors.' supervisors',
            'value' => $supervisors,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function scheduler(): array
    {
        $beat = Cache::get(SchedulerHeartbeat::KEY);
        if (! is_numeric($beat)) {
            return ['status' => HealthStatus::Unknown, 'metric' => 'No heartbeat', 'detail' => 'schedule:run has not reported yet', 'value' => null];
        }

        $age = max(0, now()->getTimestamp() - (int) $beat);
        $at = CarbonImmutable::createFromTimestamp((int) $beat)->setTimezone(AdminStats::TZ);

        return [
            'status' => $this->threshold('scheduler_age_seconds', $age),
            'metric' => $this->duration($age).' ago',
            'detail' => 'last beat '.$at->format('H:i:s'),
            'value' => $age,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function reverb(): array
    {
        $options = (array) config('broadcasting.connections.reverb.options', []);
        $configured = filled(config('broadcasting.connections.reverb.key')) && filled($options['host'] ?? null);

        if (! $configured) {
            return ['status' => HealthStatus::Unknown, 'metric' => 'Not configured', 'detail' => 'REVERB_* env not set', 'value' => null];
        }

        $host = (string) $options['host'];
        $port = (int) ($options['port'] ?? 443);
        $started = hrtime(true);
        $ok = $this->probe($host, $port);
        $ms = (hrtime(true) - $started) / 1e6;

        return [
            'status' => $ok ? HealthStatus::Healthy : HealthStatus::Broken,
            'metric' => $ok ? 'Reachable' : 'Unreachable',
            'detail' => "{$host}:{$port}".($ok ? ' · '.$this->ms($ms) : '').(config('broadcasting.default') === 'reverb' ? '' : ' · not default'),
            'value' => $ok ? round($ms, 1) : null,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function ssr(): array
    {
        if (! config('inertia.ssr.enabled')) {
            return ['status' => HealthStatus::Unknown, 'metric' => 'Disabled', 'detail' => 'inertia.ssr.enabled = false', 'value' => null];
        }

        $url = rtrim((string) config('inertia.ssr.url', 'http://127.0.0.1:13714'), '/');
        $timeout = (float) config('system_health.timeouts.http_seconds', 1);

        $started = hrtime(true);
        try {
            $ok = Http::timeout($timeout)->connectTimeout($timeout)->get($url.'/health')->successful();
        } catch (Throwable) {
            $ok = false;
        }
        $ms = (hrtime(true) - $started) / 1e6;

        return [
            'status' => $ok ? HealthStatus::Healthy : HealthStatus::Degraded,
            'metric' => $ok ? $this->ms($ms) : 'Unreachable',
            'detail' => $ok ? 'SSR server responding' : 'Pages fall back to client rendering',
            'value' => $ok ? round($ms, 1) : null,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function aiReplies(): array
    {
        $row = $this->timed(fn () => DB::table('ai_usage_events')
            ->where('created_at', '>=', now()->subHour())
            ->where('purpose', 'reply')
            ->selectRaw('count(*) as calls, count(*) filter (where not success) as errors, percentile_cont(0.95) within group (order by latency_ms) filter (where success and latency_ms is not null) as p95')
            ->first());

        return $this->latencyCheck($row, 'ai_reply_p95_ms', 'replies');
    }

    /**
     * @return array<string, mixed>
     */
    private function stt(): array
    {
        $row = $this->timed(fn () => DB::table('ai_usage_events')
            ->where('created_at', '>=', now()->subHour())
            ->where('operation', 'transcribe')
            ->selectRaw('count(*) as calls, count(*) filter (where not success) as errors, percentile_cont(0.95) within group (order by latency_ms) filter (where success and latency_ms is not null) as p95')
            ->first());

        return $this->latencyCheck($row, 'stt_p95_ms', 'voice notes');
    }

    /**
     * @return array<string, mixed>
     */
    private function latencyCheck(?object $row, string $threshold, string $noun): array
    {
        $calls = (int) data_get($row, 'calls', 0);
        if ($calls === 0) {
            return ['status' => HealthStatus::Unknown, 'metric' => '—', 'detail' => "No {$noun} in the last hour", 'value' => null];
        }

        $errors = (int) data_get($row, 'errors', 0);
        $p95 = data_get($row, 'p95');
        $p95 = $p95 !== null ? (float) $p95 : null;
        $rate = $errors / $calls * 100;

        $status = $this->threshold('error_rate_pct', $rate);
        if ($p95 !== null) {
            $status = $status->worst($this->threshold($threshold, $p95));
        }

        return [
            'status' => $status,
            'metric' => 'p95 '.($p95 === null ? '—' : $this->seconds($p95)),
            'detail' => number_format($calls).' '.$noun.' · '.round($rate, 1).'% errors (1 h)',
            'value' => $p95 !== null ? round($p95 / 1000, 2) : null,
        ];
    }

    /**
     * LLM providers: error rate + p95 latency in the last hour, and the fallback state.
     *
     * @return array{providers: list<array<string, mixed>>, fallback: array<string, mixed>|null}
     */
    private function llmProviders(): array
    {
        $rows = $this->timed(fn () => DB::table('ai_usage_events')
            ->where('created_at', '>=', now()->subHour())
            ->whereIn('operation', ['text', 'structured'])
            ->groupBy('provider')
            ->selectRaw('provider, count(*) as calls, count(*) filter (where not success) as errors, count(*) filter (where success) as ok, percentile_cont(0.95) within group (order by latency_ms) filter (where success and latency_ms is not null) as p95')
            ->get())->keyBy('provider');

        /** @var list<string> $order */
        $order = array_values(array_filter((array) config('ai-models.order', []), fn ($p): bool => AiProvider::tryFrom((string) $p) !== null));
        $configured = array_values(array_filter($order, fn (string $p): bool => filled(config("ai.providers.{$p}.key"))));
        $primary = $configured[0] ?? null;

        $keys = array_values(array_unique([...$configured, ...$rows->keys()->map(fn ($k): string => (string) $k)->all()]));

        $providers = [];
        foreach ($keys as $key) {
            $row = $rows->get($key);
            $calls = (int) ($row->calls ?? 0);
            $errors = (int) ($row->errors ?? 0);
            $p95 = isset($row->p95) ? (float) $row->p95 : null;
            $rate = $calls > 0 ? $errors / $calls * 100 : null;

            $status = match (true) {
                $calls === 0 => HealthStatus::Unknown,
                default => $this->threshold('error_rate_pct', (float) $rate)
                    ->worst($p95 !== null ? $this->threshold('ai_reply_p95_ms', $p95) : HealthStatus::Healthy),
            };

            $providers[] = [
                'key' => $key,
                'name' => $this->providerName($key),
                'status' => $status->value,
                'primary' => $key === $primary,
                'configured' => in_array($key, $configured, true),
                'calls_1h' => $calls,
                'error_rate' => $rate === null ? null : round($rate, 1),
                'p95_ms' => $p95 === null ? null : (int) round($p95),
                'detail' => $calls === 0
                    ? 'No calls in the last hour'
                    : round((float) $rate, 1).'% errors · p95 '.($p95 === null ? '—' : $this->seconds($p95)),
            ];
        }

        $okTotal = (int) $rows->sum(fn ($r): int => (int) $r->ok);
        $okPrimary = $primary !== null ? (int) ($rows->get($primary)->ok ?? 0) : 0;
        $share = $okTotal > 0 ? ($okTotal - $okPrimary) / $okTotal * 100 : 0.0;
        $secondary = collect($providers)->where('primary', false)->sortByDesc('calls_1h')->first();

        return [
            'providers' => $providers,
            'fallback' => $primary === null ? null : [
                'primary' => $this->providerName($primary),
                'chain' => array_map(fn (string $p): string => $this->providerName($p), $configured),
                'active' => $share > 0,
                'serving_pct' => round($share, 1),
                'provider' => $share > 0 ? ($secondary['name'] ?? null) : null,
            ],
        ];
    }

    /**
     * Failed outbound messages in the last hour per channel type.
     *
     * @return array<string, array{total: int, failed: int}>
     */
    private function outboundByChannel(): array
    {
        $rows = $this->timed(fn () => DB::table('messages')
            ->join('channels', 'channels.id', '=', 'messages.channel_id')
            ->where('messages.direction', 'outbound')
            ->where('messages.created_at', '>=', now()->subHour())
            ->groupBy('channels.type')
            ->selectRaw("channels.type as type, count(*) as total, count(*) filter (where messages.delivery_status = 'failed') as failed")
            ->get());

        $out = [];
        foreach ($rows as $row) {
            $out[(string) $row->type] = ['total' => (int) $row->total, 'failed' => (int) $row->failed];
        }

        return $out;
    }

    /**
     * @param  array<string, array{total: int, failed: int}>  $byType
     * @return list<array<string, mixed>>
     */
    private function metaDependencies(array $byType): array
    {
        $groups = [
            'meta_graph' => ['Meta Graph API', ['messenger', 'instagram', 'fb_comments']],
            'whatsapp' => ['WhatsApp Cloud API', ['whatsapp']],
            'tiktok' => ['TikTok Business API', ['tiktok']],
        ];

        $out = [];
        foreach ($groups as $key => [$name, $types]) {
            $total = 0;
            $failed = 0;
            foreach ($types as $type) {
                $total += $byType[$type]['total'] ?? 0;
                $failed += $byType[$type]['failed'] ?? 0;
            }

            $rate = $total > 0 ? $failed / $total * 100 : null;
            $out[] = [
                'key' => $key,
                'name' => $name,
                'status' => ($rate === null ? HealthStatus::Unknown : $this->threshold('error_rate_pct', $rate))->value,
                'detail' => $total === 0
                    ? 'No outbound sends in the last hour'
                    : "{$failed} / ".number_format($total).' sends failed (1 h) · '.round((float) $rate, 1).'%',
            ];
        }

        return $out;
    }

    /**
     * Payment gateways: share of payments with a failure reason in the last 24 h.
     *
     * @return list<array<string, mixed>>
     */
    private function paymentGateways(): array
    {
        $rows = $this->timed(fn () => DB::table('payments')
            ->where('created_at', '>=', now()->subDay())
            ->whereIn('gateway', ['bkash', 'sslcommerz'])
            ->groupBy('gateway')
            ->selectRaw('gateway, count(*) as total, count(*) filter (where failure_reason is not null) as failed')
            ->get())->keyBy('gateway');

        $out = [];
        foreach (['bkash' => 'bKash PGW', 'sslcommerz' => 'SSLCommerz'] as $key => $name) {
            $row = $rows->get($key);
            $total = (int) ($row->total ?? 0);
            $failed = (int) ($row->failed ?? 0);
            $rate = $total > 0 ? $failed / $total * 100 : null;

            $out[] = [
                'key' => $key,
                'name' => $name,
                'status' => ($rate === null ? HealthStatus::Unknown : $this->threshold('error_rate_pct', $rate))->value,
                'detail' => $total === 0 ? 'No payments in the last 24 h' : "{$failed} / {$total} payments failed (24 h)",
            ];
        }

        return $out;
    }

    /* ----------------------------------------------------------------- Helpers */

    /**
     * Run one check; never throws. Adds key/name and normalises the status to a string.
     *
     * @param  Closure(): array<string, mixed>  $check
     * @return array<string, mixed>
     */
    private function guard(string $key, Closure $check): array
    {
        try {
            $result = $check();
        } catch (Throwable $e) {
            Log::warning('System health check failed', ['check' => $key, 'error' => $e->getMessage()]);
            $result = [
                'status' => HealthStatus::Broken,
                'metric' => 'Check failed',
                'detail' => Str::limit(class_basename($e).': '.$e->getMessage(), 110),
                'value' => null,
            ];
        }

        $status = $result['status'];

        return [
            'key' => $key,
            'name' => self::SERVICES[$key],
            'status' => $status instanceof HealthStatus ? $status->value : (string) $status,
            'metric' => (string) $result['metric'],
            'detail' => (string) $result['detail'],
            'value' => isset($result['value']) ? (float) $result['value'] : null,
        ];
    }

    /**
     * @template T of array
     *
     * @param  Closure(): T  $fn
     * @param  T  $fallback
     * @return T
     */
    private function guardArray(Closure $fn, array $fallback): array
    {
        try {
            return $fn();
        } catch (Throwable $e) {
            Log::warning('System health aggregate failed', ['error' => $e->getMessage()]);

            return $fallback;
        }
    }

    /**
     * Run a query under a Postgres statement_timeout so a slow aggregate can never hang the page.
     *
     * @template T
     *
     * @param  Closure(): T  $query
     * @return T
     */
    private function timed(Closure $query): mixed
    {
        if (DB::connection()->getDriverName() !== 'pgsql') {
            return $query();
        }

        $ms = (int) config('system_health.timeouts.statement_ms', 1500);

        return DB::transaction(function () use ($query, $ms) {
            DB::statement("SET LOCAL statement_timeout = {$ms}");

            return $query();
        });
    }

    private function threshold(string $key, float|int $value): HealthStatus
    {
        [$degraded, $broken] = (array) config("system_health.thresholds.{$key}", [PHP_INT_MAX, PHP_INT_MAX]);

        return match (true) {
            $value >= $broken => HealthStatus::Broken,
            $value >= $degraded => HealthStatus::Degraded,
            default => HealthStatus::Healthy,
        };
    }

    private function redisReachable(): bool
    {
        if ($this->redisReachable !== null) {
            return $this->redisReachable;
        }

        $config = (array) config('database.redis.default', []);
        if (filled($config['url'] ?? null)) {
            $parts = parse_url((string) $config['url']) ?: [];
            $config['host'] = $parts['host'] ?? ($config['host'] ?? '127.0.0.1');
            $config['port'] = $parts['port'] ?? ($config['port'] ?? 6379);
        }

        return $this->redisReachable = $this->probe((string) ($config['host'] ?? '127.0.0.1'), (int) ($config['port'] ?? 6379));
    }

    private function redisTarget(): string
    {
        return config('database.redis.default.host', '127.0.0.1').':'.config('database.redis.default.port', 6379);
    }

    /** TCP reachability probe with a hard timeout. */
    private function probe(string $host, int $port): bool
    {
        $timeout = (float) config('system_health.timeouts.socket_seconds', 0.5);
        $socket = @fsockopen($host, $port, $errno, $errstr, $timeout);

        if ($socket === false) {
            return false;
        }

        fclose($socket);

        return true;
    }

    private function providerName(string $key): string
    {
        return match ($key) {
            'openai' => 'OpenAI',
            'anthropic' => 'Anthropic',
            'gemini' => 'Google Gemini',
            'xai' => 'xAI',
            default => Str::headline($key),
        };
    }

    private function ms(float $ms): string
    {
        return $ms < 10 ? number_format($ms, 1).' ms' : number_format($ms).' ms';
    }

    private function seconds(float $ms): string
    {
        return number_format($ms / 1000, 1).' s';
    }

    private function duration(int $seconds): string
    {
        return match (true) {
            $seconds < 60 => $seconds.' s',
            $seconds < 3600 => intdiv($seconds, 60).'m '.($seconds % 60).'s',
            default => intdiv($seconds, 3600).'h '.intdiv($seconds % 3600, 60).'m',
        };
    }

    private function bytes(int $bytes): string
    {
        return match (true) {
            $bytes >= 1073741824 => number_format($bytes / 1073741824, 1).' GB',
            $bytes >= 1048576 => number_format($bytes / 1048576, 1).' MB',
            default => number_format($bytes / 1024).' KB',
        };
    }
}
