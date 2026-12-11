<?php

declare(strict_types=1);

namespace App\Services\Ai;

use RuntimeException;
use Throwable;

/**
 * No configured provider could serve the call. The reply flow turns this into a polite fallback
 * message plus a hand-off to a human (`ai_unavailable`).
 */
final class AiUnavailable extends RuntimeException
{
    /**
     * @param  array<string, string>  $failures  provider => error message
     */
    public function __construct(string $message, public readonly array $failures = [], ?Throwable $previous = null)
    {
        parent::__construct($message, 0, $previous);
    }

    public static function noProviders(string $operation): self
    {
        return new self("No AI provider is configured for [{$operation}].");
    }

    /**
     * @param  array<string, string>  $failures
     */
    public static function allFailed(string $operation, array $failures, ?Throwable $last): self
    {
        return new self("Every AI provider failed for [{$operation}]: ".implode('; ', array_map(
            static fn (string $p, string $e): string => "{$p}: {$e}",
            array_keys($failures),
            $failures,
        )), $failures, $last);
    }
}
