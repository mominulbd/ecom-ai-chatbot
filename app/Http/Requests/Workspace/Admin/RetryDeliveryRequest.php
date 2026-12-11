<?php

declare(strict_types=1);

namespace App\Http\Requests\Workspace\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Retry one group of failed outbound sends (channel type + error code).
 */
class RetryDeliveryRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('platform-admin') ?? false;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'channel_type' => ['required', Rule::in(['messenger', 'instagram', 'whatsapp', 'fb_comments'])],
            'error_code' => ['required', 'string', 'max:64'],
        ];
    }
}
