<?php

declare(strict_types=1);

namespace App\Actions\Ai;

use App\Services\Ai\AiGateway;
use App\Services\Ai\Engine\KnowledgeSearch;
use Throwable;

/**
 * Knowledge "search preview": what the AI would retrieve for a customer question (hybrid search, with the query
 * embedding when a provider is available).
 */
final class SearchKnowledgePreview
{
    public function __construct(private readonly AiGateway $ai) {}

    /**
     * @return array{results: list<array{kind: string, id: string, source_title: string, content: string, score: float}>, semantic: bool}
     */
    public function handle(string $query, int $limit = 5): array
    {
        $embedding = null;
        try {
            $e = $this->ai->embed([$query], purpose: 'embed_query');
            $embedding = ['vector' => $e->vectors[0], 'model' => $e->model];
        } catch (Throwable) {
            // lexical only
        }

        return ['results' => KnowledgeSearch::search($query, $limit, $embedding), 'semantic' => $embedding !== null];
    }
}
