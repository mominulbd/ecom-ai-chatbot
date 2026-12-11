<?php

declare(strict_types=1);

namespace App\Http\Requests\Channels;

class UpdateChannelRequest extends ChannelRequest
{
    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'ai_enabled' => ['sometimes', 'boolean'],
            'name' => ['sometimes', 'string', 'min:1', 'max:120'],
        ];
    }
}
