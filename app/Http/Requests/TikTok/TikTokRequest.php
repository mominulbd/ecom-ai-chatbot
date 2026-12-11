<?php

declare(strict_types=1);

namespace App\Http\Requests\TikTok;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Read access / comment moderation: any workspace member (owner, admin, agent).
 */
class TikTokRequest extends FormRequest
{
    public function authorize(): bool
    {
        return (bool) $this->user()?->can('access-workspace');
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [];
    }
}
