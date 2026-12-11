<?php

declare(strict_types=1);

namespace App\Services\Ai\Tools;

use App\Services\Ai\Engine\ToolContext;
use Illuminate\Support\Facades\Log;
use Laravel\Ai\Contracts\Tool;
use Laravel\Ai\Tools\Request;
use Stringable;
use Throwable;

/**
 * Base class for the reply agent's tools (laravel/ai Tool contract). Each call is traced in the TurnState, its raw
 * output (money in poisha) is kept for the price/stock verifier, and the model sees money as taka.
 */
abstract class AgentTool implements Tool
{
    public function __construct(protected readonly ToolContext $ctx) {}

    abstract public function name(): string;

    /**
     * @param  array<string, mixed>  $args
     * @return array<string, mixed>
     */
    abstract protected function execute(array $args): array;

    public function handle(Request $request): Stringable|string
    {
        $args = $request->all();
        $started = hrtime(true);

        try {
            $result = $this->execute($args);
            $ok = empty($result['error']);
            $this->ctx->state->outputs[] = $result;
            $this->trace($args, $ok, $this->summarize($result), $started);

            return (string) json_encode(self::forModel($result), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        } catch (Throwable $e) {
            Log::warning('ai.tool_failed', ['tool' => $this->name(), 'error' => $e->getMessage()]);
            $this->trace($args, false, 'error: '.mb_substr($e->getMessage(), 0, 200), $started);

            return (string) json_encode(['error' => 'tool_failed', 'message' => 'This lookup failed. Do not guess; offer to have a team member follow up.']);
        }
    }

    /**
     * Model-facing view: money fields `*_minor` (poisha) become `*_taka` (BDT) so the model never divides by 100.
     */
    public static function forModel(mixed $value): mixed
    {
        if (! is_array($value)) {
            return $value;
        }
        $out = [];
        foreach ($value as $k => $v) {
            if (is_string($k) && str_ends_with($k, '_minor') && (is_int($v) || is_float($v))) {
                $out[substr($k, 0, -6).'_taka'] = $v / 100;
            } else {
                $out[$k] = self::forModel($v);
            }
        }

        return $out;
    }

    /**
     * @param  array<string, mixed>  $result
     */
    protected function summarize(array $result): string
    {
        return empty($result['error']) ? 'ok' : 'error: '.$result['error'];
    }

    /**
     * @param  array<string, mixed>  $args
     */
    private function trace(array $args, bool $ok, ?string $summary, int|float $started): void
    {
        $this->ctx->state->trace[] = [
            'name' => $this->name(),
            'args' => $args,
            'ok' => $ok,
            'summary' => $summary,
            'latency_ms' => (int) round((hrtime(true) - $started) / 1_000_000),
        ];
    }

    protected static function takaToMinor(mixed $taka): ?int
    {
        return is_numeric($taka) ? (int) round((float) $taka * 100) : null;
    }
}
