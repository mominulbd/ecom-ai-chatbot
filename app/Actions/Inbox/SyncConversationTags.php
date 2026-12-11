<?php

declare(strict_types=1);

namespace App\Actions\Inbox;

use App\Models\Conversation;
use App\Models\Tag;

/**
 * Replaces a conversation's tag set (unknown tag ids are rejected by the request).
 */
final class SyncConversationTags
{
    /**
     * @param  list<string>  $tagIds
     */
    public function handle(Conversation $c, array $tagIds): Conversation
    {
        $ids = Tag::query()->whereKey(array_values(array_unique($tagIds)))->pluck('id')->all();
        $c->tags()->sync(collect($ids)->mapWithKeys(fn ($id) => [$id => ['workspace_id' => $c->workspace_id]])->all());

        return BroadcastConversation::updated($c);
    }
}
