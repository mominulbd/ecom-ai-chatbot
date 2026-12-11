<?php

declare(strict_types=1);

namespace App\Services\Ai\Tools;

use App\Services\Ai\Engine\KnowledgeSearch;
use Illuminate\Contracts\JsonSchema\JsonSchema;

final class SearchKnowledgeTool extends AgentTool
{
    public function name(): string
    {
        return 'search_knowledge';
    }

    public function description(): string
    {
        return 'Search the shop\'s knowledge base (FAQ, policies: return/exchange, payment incl. bKash, shop address, timings, size guides). '
            .'Use for any non-product question. Answer only from the returned content.';
    }

    public function schema(JsonSchema $schema): array
    {
        return [
            'query' => $schema->string()->min(1)->max(300)->required(),
            'limit' => $schema->integer()->min(1)->max(8),
        ];
    }

    protected function execute(array $args): array
    {
        $state = $this->ctx->state;
        $state->retrievalCalls++;
        $query = (string) ($args['query'] ?? '');
        $results = KnowledgeSearch::search($query, (int) ($args['limit'] ?? 4), ($this->ctx->embedQuery)($query));

        if ($results !== []) {
            $state->retrievalHits++;
        }
        foreach ($results as $r) {
            $state->addSource(['kind' => $r['kind'], 'id' => $r['id'], 'title' => $r['source_title'], 'score' => $r['score']]);
        }

        return ['results' => array_map(fn (array $r): array => ['source' => $r['source_title'], 'content' => $r['content']], $results)];
    }

    protected function summarize(array $result): string
    {
        return count($result['results'] ?? []).' result(s)';
    }
}
