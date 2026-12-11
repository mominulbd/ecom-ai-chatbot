<?php

declare(strict_types=1);

namespace App\Actions\Inbox;

use App\Models\Tag;
use App\Support\Audit;

/**
 * Workspace tag catalog (used on conversations and contacts).
 */
final class ManageTags
{
    /**
     * @param  array{name: string, color?: ?string}  $data
     */
    public function create(array $data): Tag
    {
        return Tag::query()->firstOrCreate(['name' => trim($data['name'])], ['color' => $data['color'] ?? '#4F46E5']);
    }

    /**
     * @param  array{name?: string, color?: string|null}  $data
     */
    public function update(Tag $tag, array $data): Tag
    {
        $tag->update(array_filter($data, fn ($v) => $v !== null));
        Audit::record('tag.updated', $tag);

        return $tag;
    }

    public function delete(Tag $tag): void
    {
        Audit::record('tag.deleted', $tag, ['name' => $tag->name]);
        $tag->delete();
    }
}
