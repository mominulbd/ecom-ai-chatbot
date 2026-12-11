<?php

declare(strict_types=1);

namespace App\Http\Requests\Inbox;

class SyncTagsRequest extends InboxRequest
{
    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return ['tag_ids' => ['present', 'array', 'max:20'], 'tag_ids.*' => ['uuid', $this->existsInWorkspace('tags')]];
    }
}
