<?php

declare(strict_types=1);

namespace App\Http\Requests\Inbox;

class SendMessageRequest extends InboxRequest
{
    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'text' => ['required_without:attachments', 'nullable', 'string', 'max:4000'],
            'client_message_id' => ['sometimes', 'nullable', 'uuid'],
            'attachments' => ['sometimes', 'array', 'max:5'],
            'attachments.*' => ['file', 'max:10240', 'mimes:jpg,jpeg,png,webp,gif,pdf,mp3,ogg,m4a,aac,mp4'],
        ];
    }
}
