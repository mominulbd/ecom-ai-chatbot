<?php

declare(strict_types=1);

namespace App\Http\Requests\TikTok;

class ReplyTikTokCommentRequest extends TikTokRequest
{
    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            // TikTok's limit for comment replies is 1,200 characters.
            'text' => ['required', 'string', 'max:1200'],
        ];
    }
}
