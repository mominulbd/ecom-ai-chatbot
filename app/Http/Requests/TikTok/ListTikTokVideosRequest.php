<?php

declare(strict_types=1);

namespace App\Http\Requests\TikTok;

class ListTikTokVideosRequest extends TikTokRequest
{
    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'cursor' => ['sometimes', 'integer', 'min:0'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:20'],
        ];
    }
}
