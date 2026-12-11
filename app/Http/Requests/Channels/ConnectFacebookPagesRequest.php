<?php

declare(strict_types=1);

namespace App\Http\Requests\Channels;

class ConnectFacebookPagesRequest extends ChannelRequest
{
    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'session' => ['required', 'string', 'max:64'],
            'page_ids' => ['required', 'array', 'min:1', 'max:20'],
            'page_ids.*' => ['required', 'string', 'max:64', 'regex:/^\d+$/'],
            'enable_comments' => ['sometimes', 'boolean'],
        ];
    }
}
