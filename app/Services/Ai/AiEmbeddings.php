<?php

declare(strict_types=1);

namespace App\Services\Ai;

use App\Enums\AiProvider;

/**
 * Result of AiGateway::embed(). Store `model` next to the vectors (`embedding_model` columns).
 */
final readonly class AiEmbeddings
{
    /**
     * @param  list<list<float>>  $vectors  one per input text, same order
     */
    public function __construct(
        public array $vectors,
        public AiProvider $provider,
        public string $model,
        public int $dimensions,
        public AiUsage $usage,
        public int $costUsdMicros,
    ) {}

    /**
     * @return list<float>
     */
    public function first(): array
    {
        return $this->vectors[0] ?? [];
    }
}
