<?php

declare(strict_types=1);

namespace App\Services\TikTok;

use BackedEnum;
use Carbon\CarbonImmutable;
use DateTimeInterface;
use Illuminate\Support\Facades\Log;
use ReflectionClass;
use ReflectionMethod;
use ReflectionNamedType;
use Throwable;

/**
 * Calls a cross-domain inbound contract (CHANNELS' RecordInboundMessage / RecordInboundComment) whose DTO may not
 * exist yet or whose constructor we do not control. The DTO class is read from the action's `handle()` signature
 * (second parameter) and built by matching constructor parameter names (camelCase or snake_case) against $values.
 *
 * Returns null when the action/DTO is missing or the DTO cannot be built from the values we have; callers then fall
 * back to their own persistence. Exceptions thrown by the action itself are NOT swallowed.
 */
final class ContractBridge
{
    /**
     * @param  class-string|string  $actionClass
     * @param  array<string, mixed>  $values  camelCase keys
     */
    public static function call(string $actionClass, object $first, array $values): mixed
    {
        $dto = self::dto($actionClass, $values);
        if ($dto === null) {
            return null;
        }

        return app($actionClass)->handle($first, $dto);
    }

    /**
     * @param  array<string, mixed>  $values
     */
    public static function dto(string $actionClass, array $values): ?object
    {
        if (! class_exists($actionClass) || ! method_exists($actionClass, 'handle')) {
            return null;
        }

        try {
            $params = (new ReflectionMethod($actionClass, 'handle'))->getParameters();
            $type = isset($params[1]) ? $params[1]->getType() : null;
            if (! $type instanceof ReflectionNamedType || $type->isBuiltin() || ! class_exists($type->getName())) {
                return null;
            }
            $class = new ReflectionClass($type->getName());

            if ($class->hasMethod('fromArray') && $class->getMethod('fromArray')->isStatic()) {
                $dto = $class->getMethod('fromArray')->invoke(null, self::snake($values) + $values);

                return is_object($dto) ? $dto : null;
            }

            $ctor = $class->getConstructor();
            $args = [];
            foreach ($ctor?->getParameters() ?? [] as $p) {
                $name = $p->getName();
                $snake = strtolower((string) preg_replace('/(?<!^)[A-Z]/', '_$0', $name));
                $camel = lcfirst(str_replace('_', '', ucwords($name, '_')));
                $has = array_key_exists($name, $values) || array_key_exists($camel, $values) || array_key_exists($snake, $values);
                if (! $has) {
                    if ($p->isDefaultValueAvailable()) {
                        continue;
                    }
                    if ($p->allowsNull()) {
                        $args[$name] = null;

                        continue;
                    }

                    Log::info('tiktok.contract_bridge.missing_param', ['dto' => $class->getName(), 'param' => $name]);

                    return null;
                }
                $value = $values[$name] ?? $values[$camel] ?? $values[$snake] ?? null;
                $args[$name] = self::coerce($value, $p->getType());
            }

            return $class->newInstanceArgs($args);
        } catch (Throwable $e) {
            Log::info('tiktok.contract_bridge.unbuildable', ['action' => $actionClass, 'error' => $e->getMessage()]);

            return null;
        }
    }

    private static function coerce(mixed $value, mixed $type): mixed
    {
        if (! $type instanceof ReflectionNamedType || $value === null) {
            return $value;
        }
        $name = $type->getName();
        if (is_subclass_of($name, BackedEnum::class) && (is_string($value) || is_int($value))) {
            return $name::tryFrom($value) ?? $value;
        }
        if (($name === DateTimeInterface::class || is_subclass_of($name, DateTimeInterface::class) || $name === CarbonImmutable::class)
            && ! $value instanceof DateTimeInterface) {
            return CarbonImmutable::parse((string) $value);
        }
        if ($name === 'string' && is_scalar($value)) {
            return (string) $value;
        }

        return $value;
    }

    /**
     * @param  array<string, mixed>  $values
     * @return array<string, mixed>
     */
    private static function snake(array $values): array
    {
        $out = [];
        foreach ($values as $k => $v) {
            $out[strtolower((string) preg_replace('/(?<!^)[A-Z]/', '_$0', $k))] = $v;
        }

        return $out;
    }
}
