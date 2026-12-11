<?php

declare(strict_types=1);

namespace App\Http\Resources\Ai;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * AI usage summary (App\Actions\Ai\UsageSummary): replies, calls, tokens, cost (USD micros + BDT), per provider,
 * per purpose and per day.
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
        return $this->resource;
    }
}
