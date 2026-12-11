<?php

declare(strict_types=1);

namespace App\Actions\Ai;

use App\Models\KnowledgeItem;
use App\Support\Audit;

/** Deletes a Q&A item (its chunk cascades). */
final class DeleteKnowledgeItem
{
    public function handle(KnowledgeItem $item): void
    {
        Audit::record('knowledge.item_deleted', $item, ['question' => mb_substr((string) $item->question, 0, 120)]);
        $item->delete();
    }
}
