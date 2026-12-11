<?php

declare(strict_types=1);

namespace App\Http\Requests\Inbox;

use App\Enums\ConversationStatus;
use Illuminate\Validation\Rule;

class UpdateConversationStatusRequest extends InboxRequest
{
    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return ['status' => ['required', Rule::enum(ConversationStatus::class)]];
    }
}
