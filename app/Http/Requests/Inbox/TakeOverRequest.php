<?php

declare(strict_types=1);

namespace App\Http\Requests\Inbox;

class TakeOverRequest extends InboxRequest
{
    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return ['assign_to_me' => ['sometimes', 'boolean'], 'reply_now' => ['sometimes', 'boolean']];
    }
}
