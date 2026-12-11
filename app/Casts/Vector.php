<?php

declare(strict_types=1);

namespace App\Casts;

use Illuminate\Contracts\Database\Eloquent\CastsAttributes;
use Illuminate\Database\Eloquent\Model;

/**
 * pgvector column <-> list<float>. Stored as the textual vector literal "[0.1,0.2,...]".
 *
 * @implements CastsAttributes<list<float>|null, list<float>|string|null>
 */
final class Vector implements CastsAttributes
{
    /**
     * @param  array<string, mixed>  $attributes
     * @return list<float>|null
     */
    public function get(Model $model, string $key, mixed $value, array $attributes): ?array
    {
        if ($value === null || $value === '') {
            return null;
        }

        return array_map(floatval(...), explode(',', trim((string) $value, '[]')));
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function set(Model $model, string $key, mixed $value, array $attributes): ?string
    {
        if ($value === null) {
            return null;
        }

        return is_string($value) ? $value : self::literal($value);
    }

    /**
     * @param  iterable<int|float>  $vector
     */
    public static function literal(iterable $vector): string
    {
        $parts = [];
        foreach ($vector as $v) {
            $parts[] = (string) (float) $v;
        }

        return '['.implode(',', $parts).']';
    }
}
