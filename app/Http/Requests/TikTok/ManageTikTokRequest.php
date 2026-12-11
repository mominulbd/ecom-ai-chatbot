<?php

declare(strict_types=1);

namespace App\Http\Requests\TikTok;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Connect / disconnect / sync the TikTok account: owners and admins only.
 */
class ManageTikTokRequest extends FormRequest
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
        return [];
    }
}
