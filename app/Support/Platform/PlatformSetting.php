<?php

declare(strict_types=1);

namespace App\Support\Platform;

use App\Enums\ActorType;
use App\Models\User;
use App\Support\Audit;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use InvalidArgumentException;

/**
 * Operator-editable platform settings (Admin → Platform settings). Registry: config/platform_settings.php.
 *
 *     PlatformSetting::get('fx.bdt_per_usd', AdminStats::BDT_PER_USD);  // stored value, else the given default
 *     PlatformSetting::value('vat.rate_percent');                         // stored value, else the registry default
 *     PlatformSetting::set('fx.bdt_per_usd', 123.5, $admin, 'Bangladesh Bank rate 15 Dec');
 *
 * Reads go through one forever cache entry (all stored values), busted on every save. `set()` validates
 * against the registry rules, writes the history row (before/after + reason) and the audit log.
 */
final class PlatformSetting
{
    public const string CACHE_KEY = 'platform_settings.values';

    public static function get(string $key, mixed $default = null): mixed
    {
        $all = self::stored();

        return array_key_exists($key, $all) ? self::cast($key, $all[$key]) : $default;
    }

    /** The effective value: stored, else the registry default. */
    public static function value(string $key): mixed
    {
        return self::get($key, self::default($key));
    }

    /**
     * Stored values only (key => raw decoded json), cached forever.
     *
     * @return array<string, mixed>
     */
    public static function stored(): array
    {
        /** @var array<string, mixed>|null $cached */
        $cached = Cache::get(self::CACHE_KEY);
        if (is_array($cached)) {
            return $cached;
        }

        // Before the migration ran (fresh installs, old test databases): defaults only, nothing cached.
        if (! Schema::hasTable('platform_settings')) {
            return [];
        }

        $values = DB::table('platform_settings')->pluck('value', 'key')
            ->map(fn (mixed $v): mixed => is_string($v) ? json_decode($v, true) : $v)
            ->all();

        Cache::forever(self::CACHE_KEY, $values);

        return $values;
    }

    public static function flush(): void
    {
        Cache::forget(self::CACHE_KEY);
    }

    /**
     * @return array<string, array{group: string, type: string, label: string, hint?: string, default?: mixed, default_config?: string, rules: list<string>}>
     */
    public static function registry(): array
    {
        /** @var array<string, array{group: string, type: string, label: string, hint?: string, default?: mixed, default_config?: string, rules: list<string>}> $settings */
        $settings = config('platform_settings.settings', []);

        return $settings;
    }

    /**
     * @return array{group: string, type: string, label: string, hint?: string, default?: mixed, default_config?: string, rules: list<string>}
     */
    public static function definition(string $key): array
    {
        return self::registry()[$key] ?? throw new InvalidArgumentException("Unknown platform setting [{$key}].");
    }

    public static function default(string $key): mixed
    {
        $def = self::definition($key);

        $value = match (true) {
            $def['type'] === 'price_table' => LlmPriceTable::defaults(),
            isset($def['default_config']) => config($def['default_config']),
            default => $def['default'] ?? null,
        };

        return $value === null ? null : self::cast($key, $value);
    }

    /** Form field name for a key (dots would collide with validation's nested notation). */
    public static function field(string $key): string
    {
        return Str::replace('.', '_', $key);
    }

    /**
     * Validation rules for one setting, under `$attribute`.
     *
     * @return array<string, list<mixed>>
     */
    public static function rules(string $key, string $attribute): array
    {
        $def = self::definition($key);
        $rules = [$attribute => $def['rules']];

        if ($def['type'] === 'price_table') {
            $rules += [
                "{$attribute}.*" => ['required', 'array'],
                "{$attribute}.*.model" => ['required', 'string', 'max:100', 'regex:/^[A-Za-z0-9._:\/-]+$/', 'distinct'],
                "{$attribute}.*.provider" => ['nullable', 'string', 'max:32'],
                "{$attribute}.*.input" => ['required', 'numeric', 'min:0', 'max:1000'],
                "{$attribute}.*.output" => ['required', 'numeric', 'min:0', 'max:1000'],
                "{$attribute}.*.cached_input" => ['nullable', 'numeric', 'min:0', 'max:1000'],
                "{$attribute}.*.audio_minute" => ['nullable', 'numeric', 'min:0', 'max:1000'],
            ];
        }

        return $rules;
    }

    /**
     * Save a setting (validated, versioned, audited). Returns false when the value did not change.
     *
     * @throws ValidationException
     */
    public static function set(string $key, mixed $value, ?User $user, string $reason): bool
    {
        $field = self::field($key);
        Validator::make([$field => $value, 'reason' => $reason], [
            ...self::rules($key, $field),
            'reason' => ['required', 'string', 'min:5', 'max:500'],
        ], [], [$field => self::definition($key)['label']])->validate();

        $after = self::cast($key, $value);

        $changed = DB::transaction(function () use ($key, $after, $user, $reason): bool {
            $row = DB::table('platform_settings')->where('key', $key)->lockForUpdate()->first();
            $before = $row === null
                ? self::default($key)
                : self::cast($key, is_string($row->value) ? json_decode($row->value, true) : $row->value);

            if (self::encode($before) === self::encode($after)) {
                return false;
            }

            $now = now();
            $payload = ['value' => self::encode($after), 'updated_by' => $user?->getKey(), 'updated_at' => $now];

            if ($row === null) {
                DB::table('platform_settings')->insert([...$payload, 'id' => (string) Str::uuid7(), 'key' => $key, 'created_at' => $now]);
            } else {
                DB::table('platform_settings')->where('key', $key)->update($payload);
            }

            DB::table('platform_setting_changes')->insert([
                'id' => (string) Str::uuid7(),
                'key' => $key,
                'before' => self::encode($before),
                'after' => self::encode($after),
                'reason' => $reason,
                'changed_by' => $user?->getKey(),
                'created_at' => $now,
            ]);

            Audit::record('platform_setting.updated', 'platform_setting', ['key' => $key, 'before' => $before, 'after' => $after],
                reason: $reason, actor: ActorType::PlatformAdmin);

            return true;
        });

        self::flush();

        return $changed;
    }

    /** Normalise a raw value to the setting's type. */
    public static function cast(string $key, mixed $value): mixed
    {
        $type = self::registry()[$key]['type'] ?? null;
        if ($value === null || $type === null) {
            return $value;
        }

        return match ($type) {
            'float' => (float) $value,
            'int' => (int) $value,
            'string' => trim((string) $value),
            'price_table' => LlmPriceTable::normalise(is_array($value) ? $value : []),
            default => $value,
        };
    }

    private static function encode(mixed $value): string
    {
        return (string) json_encode($value, JSON_PRESERVE_ZERO_FRACTION | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    }
}
