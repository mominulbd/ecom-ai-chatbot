<?php

declare(strict_types=1);

namespace App\Http\Resources\Inbox;

use App\Models\Note;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Internal note on a conversation (never sent to the customer).
 *
 * @mixin Note
 */
class NoteResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => (string) $this->id,
            'conversation_id' => (string) $this->conversation_id,
            'body' => $this->body,
            'author' => $this->whenLoaded('author', fn () => $this->author ? UserRefResource::make($this->author)->resolve() : null),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
