<?php

declare(strict_types=1);

namespace App\Services\Ai\Engine;

use App\Casts\Vector;
use App\Models\KnowledgeChunk;
use App\Models\KnowledgeItem;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\DB;

/**
 * Hybrid knowledge retrieval (research/09 §2.6): pgvector cosine on knowledge_chunks + Postgres FTS + trigram,
 * plus direct lexical search over Q&A items (covers items whose embedding is still pending), fused with RRF.
 * Only active items and ready documents are returned. Always scoped to the current workspace.
 */
final class KnowledgeSearch
{
    private const VISIBLE = "(
        (c.source_type = 'item' and exists (select 1 from knowledge_items i where i.id = c.item_id and i.workspace_id = c.workspace_id and i.is_active))
        or (c.source_type = 'document' and exists (select 1 from knowledge_documents d where d.id = c.document_id and d.workspace_id = c.workspace_id and d.status = 'ready'))
    )";

    private const KEY = "case when c.source_type = 'item' then 'item:' || c.item_id::text else 'chunk:' || c.id::text end";

    /**
     * @param  array{vector: list<float>, model: string}|null  $embedding
     * @return list<array{kind: string, id: string, source_title: string, content: string, score: float}>
     */
    public static function search(string $query, int $limit = 4, ?array $embedding = null): array
    {
        $q = trim($query);
        $ws = CurrentWorkspace::id();
        if ($q === '' || $ws === null) {
            return [];
        }

        $lists = [];
        $keys = fn (array $rows): array => array_values(array_map(fn ($r): string => (string) $r->key, $rows));

        if ($embedding !== null) {
            $lists[] = $keys(DB::select(
                'select '.self::KEY.' as key from knowledge_chunks c
                 where c.workspace_id = ? and c.embedding is not null and c.embedding_model = ? and '.self::VISIBLE.'
                 order by c.embedding <=> ?::vector limit 30',
                [$ws, $embedding['model'], Vector::literal($embedding['vector'])],
            ));
        }

        $lists[] = $keys(DB::select(
            'select '.self::KEY.' as key from knowledge_chunks c
             where c.workspace_id = ? and '.self::VISIBLE." and to_tsvector('simple', c.content) @@ websearch_to_tsquery('simple', ?)
             order by ts_rank(to_tsvector('simple', c.content), websearch_to_tsquery('simple', ?)) desc limit 30",
            [$ws, $q, $q],
        ));

        $lists[] = $keys(DB::select(
            'select '.self::KEY.' as key from knowledge_chunks c
             where c.workspace_id = ? and '.self::VISIBLE.' and word_similarity(?, c.content) > 0.3
             order by word_similarity(?, c.content) desc limit 30',
            [$ws, $q, $q],
        ));

        $lists[] = $keys(DB::select(
            "select 'item:' || i.id::text as key from knowledge_items i
             where i.workspace_id = ? and i.is_active and (
                greatest(similarity(i.question, ?), word_similarity(?, i.question)) > 0.3
                or to_tsvector('simple', i.question || ' ' || i.answer || ' ' || i.tags::text) @@ websearch_to_tsquery('simple', ?)
             )
             order by greatest(similarity(i.question, ?), word_similarity(?, i.question)) desc limit 30",
            [$ws, $q, $q, $q, $q, $q],
        ));

        // Any single meaningful word (Banglish questions are short and noisy).
        $words = array_values(array_filter(preg_split('/\s+/u', mb_strtolower($q)) ?: [], fn (string $w): bool => mb_strlen($w) >= 4));
        if (count($words) > 1) {
            $or = implode(' or ', array_fill(0, count($words), '(i.question ilike ? or i.answer ilike ? or i.tags::text ilike ?)'));
            $bindings = [$ws];
            foreach ($words as $w) {
                $like = '%'.str_replace(['%', '_'], ['\%', '\_'], $w).'%';
                array_push($bindings, $like, $like, $like);
            }
            $lists[] = $keys(DB::select("select 'item:' || i.id::text as key from knowledge_items i where i.workspace_id = ? and i.is_active and ({$or}) limit 30", $bindings));
        }

        $fused = array_slice(ProductCatalog::rrf($lists), 0, max(1, min($limit, 20)), true);
        if ($fused === []) {
            return [];
        }

        $itemIds = [];
        $chunkIds = [];
        foreach (array_keys($fused) as $key) {
            if (str_starts_with($key, 'item:')) {
                $itemIds[] = substr($key, 5);
            } else {
                $chunkIds[] = substr($key, 6);
            }
        }

        $items = $itemIds === [] ? collect() : KnowledgeItem::query()->whereIn('id', $itemIds)->get()->keyBy('id');
        $chunks = $chunkIds === [] ? collect() : KnowledgeChunk::query()->whereIn('id', $chunkIds)->with('document:id,title')->get()->keyBy('id');

        $out = [];
        foreach ($fused as $key => $score) {
            if (str_starts_with($key, 'item:') && ($it = $items->get(substr($key, 5)))) {
                $out[] = [
                    'kind' => 'knowledge_item',
                    'id' => (string) $it->id,
                    'source_title' => (string) $it->question,
                    'content' => mb_substr("Q: {$it->question}\nA: {$it->answer}", 0, 1500),
                    'score' => round($score, 4),
                ];
            } elseif (str_starts_with($key, 'chunk:') && ($ch = $chunks->get(substr($key, 6)))) {
                $out[] = [
                    'kind' => 'knowledge_chunk',
                    'id' => (string) $ch->id,
                    'source_title' => (string) ($ch->document->title ?? ''),
                    'content' => mb_substr((string) $ch->content, 0, 1500),
                    'score' => round($score, 4),
                ];
            }
        }

        return $out;
    }
}
