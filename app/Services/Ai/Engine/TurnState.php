<?php

declare(strict_types=1);

namespace App\Services\Ai\Engine;

/**
 * Mutable state of one AI generation attempt: what the tools returned (for the verifier), the trace shown in the
 * Test Lab, retrieval sources, product cards, the order draft and an explicit human request.
 */
final class TurnState
{
    /** @var list<array{name: string, args: array<string, mixed>, ok: bool, summary: string|null, latency_ms: int}> */
    public array $trace = [];

    /** @var list<mixed> raw tool outputs (money in poisha) */
    public array $outputs = [];

    /** @var array<string, array{product_id: string, variant_id: string|null, title: string, subtitle: string|null, price_minor: int, image_url: string|null, in_stock: bool}> */
    public array $products = [];

    /** @var list<array{kind: string, id: string, title: string|null, score?: float|null}> */
    public array $sources = [];

    /** @var array<string, mixed>|null */
    public ?array $orderDraft = null;

    /** @var array{reason: string, summary: string|null}|null */
    public ?array $humanRequest = null;

    public int $retrievalCalls = 0;

    public int $retrievalHits = 0;

    public function reset(): void
    {
        $this->trace = [];
        $this->outputs = [];
        $this->products = [];
        $this->sources = [];
        $this->orderDraft = null;
        $this->humanRequest = null;
        $this->retrievalCalls = 0;
        $this->retrievalHits = 0;
    }

    /**
     * @param  array{kind: string, id: string, title: string|null, score?: float|null}  $source
     */
    public function addSource(array $source): void
    {
        foreach ($this->sources as $s) {
            if ($s['kind'] === $source['kind'] && $s['id'] === $source['id']) {
                return;
            }
        }
        $this->sources[] = $source;
    }
}
