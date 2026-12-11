<?php

declare(strict_types=1);

namespace App\Actions\Ai;

use App\Enums\EmbeddingStatus;
use App\Enums\KnowledgeDocStatus;
use App\Jobs\Ai\EmbedKnowledgeItem;
use App\Jobs\Ai\ProcessKnowledgeDocument;
use App\Models\KnowledgeDocument;
use App\Models\KnowledgeItem;

/**
 * Re-embeds knowledge (after an embedding model change or failed embeddings): one item, one document, or the whole
 * knowledge base. Returns the number of queued jobs.
 */
final class ReembedKnowledge
{
    public function handle(?KnowledgeItem $item = null, ?KnowledgeDocument $doc = null): int
    {
        if ($item !== null) {
            $item->forceFill(['embedding_status' => EmbeddingStatus::Pending])->save();
            EmbedKnowledgeItem::dispatch((string) $item->id);

            return 1;
        }
        if ($doc !== null) {
            $doc->forceFill(['status' => KnowledgeDocStatus::Uploaded, 'error' => null])->save();
            ProcessKnowledgeDocument::dispatch((string) $doc->id);

            return 1;
        }

        $count = 0;
        KnowledgeItem::query()->select('id')->chunkById(200, function ($items) use (&$count): void {
            foreach ($items as $i) {
                EmbedKnowledgeItem::dispatch((string) $i->id);
                $count++;
            }
        });
        KnowledgeItem::query()->update(['embedding_status' => EmbeddingStatus::Pending->value]);
        KnowledgeDocument::query()->select('id')->chunkById(100, function ($docs) use (&$count): void {
            foreach ($docs as $d) {
                ProcessKnowledgeDocument::dispatch((string) $d->id);
                $count++;
            }
        });

        return $count;
    }
}
