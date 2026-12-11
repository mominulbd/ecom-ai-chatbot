<?php

declare(strict_types=1);

namespace App\Http\Resources\Workspace;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * AI usage over a period (GetUsageSummary): totals, cost per provider (micro-USD), per purpose and a daily series.
 *
 * @property array<string, mixed> $resource
 */
class UsageSummaryResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $r = $this->resource;

        return [
            'period' => $r['period'],
            'from' => $r['from'],
            'to' => $r['to'],
            'ai_replies' => (int) $r['ai_replies'],
            'messages_in' => (int) $r['messages_in'],
            'messages_out' => (int) $r['messages_out'],
            'calls' => (int) $r['calls'],
            'failed_calls' => (int) $r['failed_calls'],
            'input_tokens' => (int) $r['input_tokens'],
            'output_tokens' => (int) $r['output_tokens'],
            'cost_usd_micros' => (int) $r['cost_usd_micros'],
            /** @var list<array{provider: string, calls: int, replies: int, input_tokens: int, output_tokens: int, cost_usd_micros: int}> */
            'by_provider' => $r['by_provider'],
            /** @var list<array{purpose: string, calls: int, cost_usd_micros: int}> */
            'by_purpose' => $r['by_purpose'],
            /** @var list<array{day: string, ai_replies: int, cost_usd_micros: int}> */
            'daily' => $r['daily'],
        ];
    }
}
