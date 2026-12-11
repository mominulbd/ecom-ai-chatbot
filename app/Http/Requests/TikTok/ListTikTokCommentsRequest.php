<?php

declare(strict_types=1);

namespace App\Http\Requests\TikTok;

use Illuminate\Validation\Rule;

class ListTikTokCommentsRequest extends TikTokRequest
{
    public const array STATUSES = ['all', 'unreplied', 'replied', 'hidden', 'failed'];

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'status' => ['sometimes', 'string', Rule::in(self::STATUSES)],
            'video' => ['sometimes', 'string', 'max:64'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'cursor' => ['sometimes', 'string'],
        ];
    }
}
