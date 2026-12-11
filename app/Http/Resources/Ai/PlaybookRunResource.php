<?php

declare(strict_types=1);

namespace App\Http\Resources\Ai;

use App\Models\PlaybookRun;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * One playbook execution (run log). status: pending | done | skipped | failed.
 *
 * @mixin PlaybookRun
 */
class PlaybookRunResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => (string) $this->id,
            'playbook_key' => $this->playbook_key->value,
            'status' => (string) $this->status,
            'conversation_id' => $this->conversation_id,
            'comment_id' => $this->comment_id,
            'contact_name' => $this->conversation?->contact->display_name ?? $this->comment?->author_name,
            'comment_text' => $this->comment?->text,
            'error' => $this->error,
            'created_at' => $this->created_at->toIso8601String(),
            'finished_at' => $this->finished_at?->toIso8601String(),
        ];
    }
}
