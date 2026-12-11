<?php

declare(strict_types=1);

namespace App\Actions\Ai;

use App\Enums\EmbeddingStatus;
use App\Jobs\Ai\EmbedKnowledgeItem;
use App\Models\KnowledgeItem;
use App\Models\User;
use App\Support\Audit;

/**
 * Creates or updates a Q&A knowledge item and (re-)embeds it on queue 'ai' when its text changed.
 */
final class SaveKnowledgeItem
{
    /**
     * @param  array{question?: string, answer?: string, tags?: list<string>, is_active?: bool}  $data
     */
    public function handle(?KnowledgeItem $item, User $actor, array $data): KnowledgeItem
    {
        $item ??= new KnowledgeItem(['created_by' => $actor->id]);
        if (array_key_exists('tags', $data)) {
            $data['tags'] = array_values(array_unique(array_filter(array_map(fn ($t): string => trim((string) $t), (array) $data['tags']))));
        }
        $item->fill($data);
        $textChanged = ! $item->exists || $item->isDirty(['question', 'answer', 'tags']);
        if ($textChanged) {
            $item->embedding_status = EmbeddingStatus::Pending;
        }
        $created = ! $item->exists;
        $item->save();

        Audit::record($created ? 'knowledge.item_created' : 'knowledge.item_updated', $item);

        if ($textChanged) {
            EmbedKnowledgeItem::dispatch((string) $item->id)->afterCommit();
        }

        return $item;
    }
}
