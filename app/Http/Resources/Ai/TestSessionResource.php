<?php

declare(strict_types=1);

namespace App\Http\Resources\Ai;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Test Lab session: {id, channel, provider (override or null), customer_name, turns[], created_at}. A turn is
 * {id, role: customer|ai|system, text, quick_replies?, products?, order_draft?, status?, handoff?, debug?, created_at};
 * `debug` holds provider, model, tier, confidence, intent, tool_calls, sources, verifier (+ blocked_draft),
 * latency_ms, input_tokens, output_tokens, cost_usd_micros, detected_language, register, failovers.
 *
 * @property array<string, mixed> $resource
 */
class TestSessionResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => (string) $this->resource['id'],
            'channel' => (string) $this->resource['channel'],
            'provider' => $this->resource['provider'] ?? null,
            'customer_name' => $this->resource['customer_name'] ?? null,
            'turns' => array_values((array) ($this->resource['turns'] ?? [])),
            'created_at' => (string) $this->resource['created_at'],
        ];
    }
}
