<?php

declare(strict_types=1);

namespace App\Http\Requests\Ai;

use App\Enums\PlaybookKey;
use App\Models\Playbook;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Turn a playbook on/off and/or update its config (rules depend on the playbook key).
 */
class UpdatePlaybookRequest extends FormRequest
{
    public function authorize(): bool
    {
        return (bool) $this->user()?->can('manage-workspace');
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        /** @var Playbook|null $playbook */
        $playbook = $this->route('playbook');
        $base = ['enabled' => ['sometimes', 'boolean'], 'config' => ['sometimes', 'array']];

        if ($playbook?->key === PlaybookKey::Welcome) {
            return [...$base,
                'config.message' => ['sometimes', 'required', 'string', 'max:1000'],
                'config.quick_replies' => ['sometimes', 'array', 'max:13'],
                'config.quick_replies.*.title' => ['required', 'string', 'max:20'],
                'config.quick_replies.*.payload' => ['nullable', 'string', 'max:1000'],
                'config.channels' => ['sometimes', 'array'],
                'config.channels.*' => [Rule::in(['messenger', 'instagram', 'whatsapp'])],
                'config.ai_continues' => ['sometimes', 'boolean'],
            ];
        }

        return [...$base,
            'config.trigger' => ['sometimes', Rule::in(['any', 'keywords'])],
            'config.keywords' => ['sometimes', 'array', 'max:30'],
            'config.keywords.*' => ['string', 'max:60'],
            'config.post_scope' => ['sometimes', 'array'],
            'config.post_scope.type' => ['required_with:config.post_scope', Rule::in(['all', 'posts'])],
            'config.post_scope.post_ids' => ['sometimes', 'array', 'max:50'],
            'config.post_scope.post_ids.*' => ['string', 'max:120'],
            'config.public_replies' => ['sometimes', 'array', 'min:1', 'max:10'],
            'config.public_replies.*' => ['string', 'min:1', 'max:300'],
            'config.ai_public_reply' => ['sometimes', 'boolean'],
            'config.private_message' => ['sometimes', 'nullable', 'string', 'max:1000'],
            'config.ai_private_reply' => ['sometimes', 'boolean'],
            'config.hide_comment' => ['sometimes', 'boolean'],
            'config.channels' => ['sometimes', 'array'],
            'config.channels.*' => [Rule::in(['fb_comments', 'instagram'])],
        ];
    }
}
