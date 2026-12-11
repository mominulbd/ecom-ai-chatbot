<?php

declare(strict_types=1);

namespace App\Http\Resources\Billing;

use App\Models\Plan;
use App\Support\Money;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A plan: prices per 30-day pass (VAT inclusive), annual price (pay 10, get 12), AI replies, limits, features.
 *
 * @mixin Plan
 */
class PlanResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $locale = app()->getLocale();

        return [
            'id' => $this->id,
            'key' => $this->key,
            'name' => $this->name,
            'tagline' => $this->tagline[$locale] ?? $this->tagline['bn'] ?? null,
            'price_minor' => $this->price_minor,
            'price_formatted' => Money::format($this->price_minor, $locale),
            'annual_price_minor' => $this->annual_price_minor,
            'annual_price_formatted' => $this->annual_price_minor !== null ? Money::format($this->annual_price_minor, $locale) : null,
            'ai_replies' => $this->ai_replies,
            /** @var array<string, int|null> null = unlimited */
            'limits' => $this->limits,
            /** @var array<string, bool|string> */
            'features' => $this->features,
            'sort' => $this->sort,
            'is_active' => $this->is_active,
            'is_public' => $this->is_public,
        ];
    }
}
