<?php

declare(strict_types=1);

namespace App\Http\Requests\TikTok;

class HideTikTokCommentRequest extends TikTokRequest
{
    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'hidden' => ['required', 'boolean'],
        ];
    }
}
