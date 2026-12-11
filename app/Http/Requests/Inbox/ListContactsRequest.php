<?php

declare(strict_types=1);

namespace App\Http\Requests\Inbox;

use Illuminate\Validation\Rule;

class ListContactsRequest extends InboxRequest
{
    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            ...$this->pageRules(),
            'q' => ['sometimes', 'nullable', 'string', 'max:100'],
            'channel' => ['sometimes', 'nullable', Rule::in(['messenger', 'instagram', 'whatsapp', 'fb_comments'])],
            'tag_id' => ['sometimes', 'nullable', 'uuid'],
            'has_orders' => ['sometimes', 'nullable', 'boolean'],
            'min_orders' => ['sometimes', 'nullable', 'integer', 'min:0'],
            'district' => ['sometimes', 'nullable', 'string', 'max:100'],
            'lead_stage' => ['sometimes', 'nullable', Rule::in(self::LEAD_STAGES)],
            'view' => ['sometimes', Rule::in(['all', 'mine', 'new_7d', 'awaiting_reply'])],
        ];
    }

    public const array LEAD_STAGES = ['new', 'interested', 'negotiating', 'ordered', 'repeat', 'won', 'lost'];
}
