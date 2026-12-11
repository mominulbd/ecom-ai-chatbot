<?php

declare(strict_types=1);

namespace App\Actions\Analytics;

use App\Exceptions\DomainException;
use App\Models\Workspace;
use App\Services\Analytics\ConversationFacts;
use App\Services\Analytics\DailyMetrics;
use App\Services\Analytics\Period;
use App\Services\Analytics\PlanAccess;
use App\Services\Analytics\Reports\AiReport;
use App\Services\Analytics\Reports\ConversationsReport;
use App\Services\Analytics\Reports\CostReport;
use App\Services\Analytics\Reports\OverviewReport;
use App\Services\Analytics\Reports\SalesReport;
use App\Services\Analytics\Reports\TeamReport;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use RuntimeException;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * CSV export of an analytics table (Figma 40:13437 export modal + the per-card CSV buttons). UTF-8 with BOM so Excel
 * opens Bangla text correctly. Plan-gated through `billing.feature: analytics_export` when billing defines that gate.
 */
final class ExportAnalyticsCsv
{
    public const array REPORTS = [
        'conversations', 'sales', 'team', 'ai_usage',
        'daily', 'top_products', 'intents', 'unanswered', 'top_posts', 'providers', 'whatsapp', 'orders_by_status',
    ];

    public function __construct(private readonly DailyMetrics $metrics, private readonly ConversationFacts $facts) {}

    public function handle(Workspace $workspace, string $report, Period $period): StreamedResponse
    {
        if (! PlanAccess::allows(PlanAccess::EXPORT)) {
            throw DomainException::make('PLAN_FEATURE_LOCKED', __('analytics.export.locked'), 403);
        }

        $rows = $this->rows($workspace, $report, $period);
        $name = sprintf('analytics-%s-%s_%s.csv', str_replace('_', '-', $report), $period->from->format('Ymd'), $period->to->format('Ymd'));

        return response()->streamDownload(function () use ($rows): void {
            $out = fopen('php://output', 'wb');
            if ($out === false) {
                throw new RuntimeException('Cannot open the CSV stream.');
            }
            fwrite($out, "\xEF\xBB\xBF");
            foreach ($rows as $row) {
                fputcsv($out, array_map(fn ($v) => is_bool($v) ? ($v ? 'yes' : 'no') : $v, $row), escape: '');
            }
            fclose($out);
        }, $name, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    /**
     * Header row first, then data rows (a generator for the per-record exports).
     *
     * @return iterable<int, list<mixed>>
     */
    public function rows(Workspace $workspace, string $report, Period $period): iterable
    {
        $tz = $period->timezone;
        $local = fn ($v) => $v === null ? null : CarbonImmutable::parse($v)->setTimezone($tz)->format('Y-m-d H:i');
        $taka = fn (int|float|null $minor) => $minor === null ? null : round($minor / 100, 2);

        return match ($report) {
            'conversations' => (function () use ($workspace, $period, $local) {
                yield ['conversation_id', 'created_at', 'channel', 'status', 'handled_by', 'handoff_reason', 'first_response_seconds', 'messages', 'has_order'];
                foreach ($this->facts->for($workspace->id, $period) as $f) {
                    yield [$f['id'], $local($f['created_at']), $f['channel'], $f['status'], $f['human'] ? 'human' : 'ai', $f['handoff_reason'], $f['frt'], $f['messages'], $f['has_order']];
                }
            })(),
            'sales' => (function () use ($workspace, $period, $local, $taka) {
                yield ['order_number', 'created_at', 'channel', 'source', 'status', 'payment_method', 'total_bdt', 'customer_name', 'customer_phone', 'district', 'created_by'];
                $rows = DB::table('orders as o')->leftJoin('conversations as c', 'c.id', '=', 'o.conversation_id')
                    ->where('o.workspace_id', $workspace->id)->where('o.status', '<>', 'draft')
                    ->where('o.created_at', '>=', $period->startUtc())->where('o.created_at', '<', $period->endUtc())
                    ->orderBy('o.created_at')
                    ->select(['o.number', 'o.created_at', 'c.channel_type', 'o.source', 'o.status', 'o.payment_method', 'o.total_minor', 'o.customer_name', 'o.customer_phone', 'o.district', 'o.created_by_type'])
                    ->cursor();
                foreach ($rows as $o) {
                    $channel = $o->channel_type ?? ($o->source === 'comment' ? 'fb_comments' : $o->source);
                    if ($period->filtersChannel() && ! in_array($channel, $period->channels, true)) {
                        continue;
                    }
                    yield [$o->number, $local($o->created_at), $channel, $o->source, $o->status, $o->payment_method, $taka((int) $o->total_minor), $o->customer_name, $o->customer_phone, $o->district, $o->created_by_type];
                }
            })(),
            'team' => (function () use ($workspace, $period, $taka) {
                $team = app(TeamReport::class)->build($workspace, $period);
                yield ['agent', 'role', 'chats', 'first_response_seconds', 'resolution_seconds', 'within_5_min_pct', 'csat', 'orders', 'revenue_bdt'];
                foreach ($team['agents'] as $a) {
                    yield [$a['name'], $a['role'], $a['chats'], $a['first_response'], $a['resolution'] === null ? null : (int) $a['resolution'], $a['within_sla'], $a['csat'], $a['orders'], $taka($a['revenue_minor'])];
                }
                $ai = $team['ai'];
                yield ['AI', 'ai', $ai['chats'], $ai['first_response'], $ai['resolution'] === null ? null : (int) $ai['resolution'], $ai['within_sla'], $ai['csat'], $ai['orders'], $taka($ai['revenue_minor'])];
            })(),
            'ai_usage' => (function () use ($workspace, $period, $taka) {
                yield ['date', 'ai_replies', 'ai_calls', 'tokens_in', 'tokens_out', 'cost_usd', 'cost_bdt'];
                foreach ($this->metrics->series($workspace->id, $period) as $day => $byChannel) {
                    $m = $byChannel['all'] ?? [];
                    $micros = $m['ai_cost_usd_micros'] ?? 0;
                    yield [$day, $m['ai_replies'] ?? 0, $m['ai_calls'] ?? 0, $m['ai_tokens_in'] ?? 0, $m['ai_tokens_out'] ?? 0, round($micros / 1_000_000, 4), $taka(CostReport::usdMicrosToMinor($micros))];
                }
            })(),
            'daily' => (function () use ($workspace, $period, $taka) {
                yield ['date', 'conversations', 'ai_resolved', 'handoffs', 'messages_in', 'orders', 'revenue_bdt', 'comments'];
                foreach ($this->metrics->series($workspace->id, $period) as $day => $byChannel) {
                    $one = [$day => $byChannel];
                    $c = $period->channels;
                    yield [$day, DailyMetrics::sum($one, 'conversations', $c), DailyMetrics::sum($one, 'conv_ai_resolved', $c), DailyMetrics::sum($one, 'conv_handoffs', $c), DailyMetrics::sum($one, 'msg_in', $c), DailyMetrics::sum($one, 'orders', $c), $taka(DailyMetrics::sum($one, 'revenue_minor', $c)), DailyMetrics::sum($one, 'comments', $c)];
                }
            })(),
            'top_products' => (function () use ($workspace, $period, $taka) {
                yield ['product_id', 'name', 'sku', 'stock', 'orders', 'revenue_bdt', 'questions', 'conversion_pct'];
                foreach (app(OverviewReport::class)->topProducts($workspace, $period, 50) as $p) {
                    yield [$p['product_id'], $p['name'], $p['sku'], $p['stock'], $p['orders'], $taka($p['revenue_minor']), $p['inquiries'], $p['conversion']];
                }
            })(),
            'intents' => (function () use ($workspace, $period) {
                yield ['intent', 'conversations', 'ai_resolution_pct', 'median_response_seconds'];
                foreach (app(ConversationsReport::class)->build($workspace, $period)['intents'] as $i) {
                    yield [$i['intent'], $i['conversations'], $i['ai_resolution'], $i['response_seconds']];
                }
            })(),
            'unanswered' => (function () use ($workspace, $period, $local) {
                yield ['question', 'times', 'last_asked', 'channel'];
                foreach (app(AiReport::class)->unanswered($workspace, $period, 500)['rows'] as $q) {
                    yield [$q['question'], $q['count'], $local($q['last_at']), $q['channel']];
                }
            })(),
            'top_posts' => (function () use ($workspace, $period, $local, $taka) {
                yield ['post_id', 'preview', 'channel', 'first_comment_at', 'comments', 'dms', 'orders', 'revenue_bdt', 'permalink'];
                foreach (app(SalesReport::class)->topPosts($workspace, $period, 100) as $p) {
                    yield [$p['post_id'], $p['preview'], $p['channel'], $local($p['first_at']), $p['comments'], $p['dms'], $p['orders'], $taka($p['revenue_minor']), $p['permalink']];
                }
            })(),
            'providers' => (function () use ($workspace, $period, $taka) {
                yield ['provider', 'calls', 'failures', 'tokens_in', 'tokens_out', 'cost_usd', 'cost_bdt', 'avg_latency_ms'];
                foreach (app(CostReport::class)->providers($workspace, $period) as $p) {
                    yield [$p['provider'], $p['calls'], $p['failures'], $p['tokens_in'], $p['tokens_out'], round($p['cost_usd_micros'] / 1_000_000, 4), $taka($p['cost_minor']), $p['latency_ms']];
                }
            })(),
            'whatsapp' => (function () use ($workspace, $period, $taka) {
                yield ['number', 'status', 'service_conversations', 'marketing_templates', 'utility_templates', 'meta_fee_bdt_estimate'];
                foreach (app(CostReport::class)->whatsapp($workspace, $period) as $w) {
                    yield [$w['phone'], $w['status'], $w['service'], $w['marketing'], $w['utility'], $taka($w['fee_minor'])];
                }
            })(),
            'orders_by_status' => (function () use ($workspace, $period) {
                yield ['status', 'orders'];
                foreach (app(SalesReport::class)->ordersByStatus($workspace, $period)['rows'] as $r) {
                    yield [$r['status'], $r['count']];
                }
            })(),
            default => throw DomainException::make('UNKNOWN_REPORT', __('analytics.export.unknown'), 422),
        };
    }
}
