<?php

declare(strict_types=1);

namespace App\Http\Requests\Platform;

use App\Enums\Platform\IncidentSeverity;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Edit an active incident (title, EN/BN banner message, severity).
 */
class UpdateIncidentRequest extends FormRequest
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
            'title' => ['sometimes', 'required', 'string', 'max:160'],
            'message_en' => ['sometimes', 'required', 'string', 'max:500'],
            'message_bn' => ['sometimes', 'required', 'string', 'max:500'],
            'severity' => ['sometimes', 'required', Rule::enum(IncidentSeverity::class)],
            'reason' => ['nullable', 'string', 'max:500'],
        ];
    }
}
