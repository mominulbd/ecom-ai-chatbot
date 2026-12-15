<?php

declare(strict_types=1);

namespace App\Http\Requests\Platform;

use App\Enums\Platform\IncidentSeverity;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Declare a platform incident (Admin → System health).
 */
class StoreIncidentRequest extends FormRequest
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
            'title' => ['required', 'string', 'max:160'],
            'message_en' => ['required', 'string', 'max:500'],
            'message_bn' => ['required', 'string', 'max:500'],
            'severity' => ['required', Rule::enum(IncidentSeverity::class)],
            'show_banner' => ['boolean'],
            'reason' => ['nullable', 'string', 'max:500'],
        ];
    }
}
