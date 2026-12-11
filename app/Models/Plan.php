<?php

declare(strict_types=1);

namespace App\Models;

/**
 * A SaaS plan (platform table, not tenant scoped). Prices are VAT inclusive, per 30-day pass.
 *
 * @property string $id
 * @property string $key
 * @property string $name
 * @property array<string, string> $tagline
 * @property int $price_minor
 * @property int|null $annual_price_minor
 * @property int $ai_replies
 * @property array<string, int|null> $limits
 * @property array<string, bool|string> $features
 * @property int $sort
 * @property bool $is_active
 * @property bool $is_public
 */
class Plan extends BaseModel
{
    /** @var array<string, string> */
    protected $attributes = ['tagline' => '{}', 'limits' => '{}', 'features' => '{}'];

    protected function casts(): array
    {
        return [
            'tagline' => 'array',
            'limits' => 'array',
            'features' => 'array',
            'price_minor' => 'integer',
            'annual_price_minor' => 'integer',
            'ai_replies' => 'integer',
            'sort' => 'integer',
            'is_active' => 'boolean',
            'is_public' => 'boolean',
        ];
    }

    public static function findByKey(string $key): ?self
    {
        return self::query()->where('key', $key)->first();
    }

    /** Limit value; null = unlimited, missing = 0. */
    public function limit(string $key): ?int
    {
        if (! array_key_exists($key, $this->limits ?? [])) {
            return 0;
        }

        $value = $this->limits[$key];

        return $value === null ? null : (int) $value;
    }

    public function feature(string $key): bool|string|null
    {
        return $this->features[$key] ?? null;
    }

    public function isFree(): bool
    {
        return $this->price_minor === 0;
    }
}
