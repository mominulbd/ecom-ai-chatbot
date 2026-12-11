<?php

declare(strict_types=1);

namespace App\Http\Requests\TikTok;

use App\Actions\TikTok\UpdateTikTokSettings;
use Illuminate\Validation\Rule;

class UpdateTikTokSettingsRequest extends ManageTikTokRequest
{
    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'comment_reply_mode' => ['sometimes', 'string', Rule::in(UpdateTikTokSettings::REPLY_MODES)],
            'notify_dm_available' => ['sometimes', 'boolean'],
        ];
    }
}
