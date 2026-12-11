<?php

declare(strict_types=1);

namespace App\Http\Resources\Inbox;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Compact user reference (assignee, message sender, note author).
 *
 * @mixin User
 */
class UserRefResource extends JsonResource
{
    /**
     * @return array{id: string, name: string, avatar_url: ?string}
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => (string) $this->id,
            'name' => (string) $this->name,
            'avatar_url' => $this->avatar_url,
        ];
    }
}
