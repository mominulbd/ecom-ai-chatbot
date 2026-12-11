<?php

declare(strict_types=1);

namespace App\Jobs\Ai;

use App\Enums\EmbeddingStatus;
use App\Enums\KnowledgeSourceType;
use App\Jobs\Concerns\InteractsWithWorkspace;
use App\Models\KnowledgeChunk;
use App\Models\KnowledgeItem;
use App\Services\Ai\AiGateway;
use App\Services\Ai\Engine\TextChunker;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;
use Throwable;

/**
 * Embeds one Q&A item as a single chunk (queue 'ai'). The chunk text is stored even when embedding fails, so
 * lexical search keeps working; the item's embedding_status shows ready / failed.
 */
final class EmbedKnowledgeItem implements ShouldQueue
{
    use InteractsWithWorkspace, Queueable;

    public int $tries = 3;

    /** @var list<int> */
    public array $backoff = [10, 60];

    public function __construct(public string $itemId, ?string $workspaceId = null)
    {
        $this->workspaceId = $workspaceId ?? CurrentWorkspace::id() ?? (string) DB::table('knowledge_items')->where('id', $itemId)->value('workspace_id');
        $this->onQueue('ai');
    }

    public function handle(AiGateway $ai): void
    {
        $item = KnowledgeItem::query()->find($this->itemId);
        if ($item === null) {
            return;
        }

        $content = "প্রশ্ন / Question: {$item->question}\nউত্তর / Answer: {$item->answer}";
        if (! empty($item->tags)) {
            $content .= "\nTags: ".implode(', ', (array) $item->tags);
        }

        $vector = null;
        $model = null;
        try {
            $e = $ai->embed([$content], purpose: 'embed');
            $vector = $e->vectors[0];
            $model = $e->model;
        } catch (Throwable $e) {
            report($e);
        }

        DB::transaction(function () use ($item, $content, $vector, $model): void {
            KnowledgeChunk::query()->where('item_id', $item->id)->delete();
            KnowledgeChunk::query()->create([
                'source_type' => KnowledgeSourceType::Item,
                'item_id' => $item->id,
                'chunk_index' => 0,
                'content' => $content,
                'token_count' => TextChunker::estimateTokens($content),
                'embedding' => $vector,
                'embedding_model' => $model,
                'metadata' => ['tags' => $item->tags],
            ]);
            $item->forceFill(['embedding_status' => $vector !== null ? EmbeddingStatus::Ready : EmbeddingStatus::Failed])->saveQuietly();
        });
    }
}
