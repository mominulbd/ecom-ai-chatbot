<?php

declare(strict_types=1);

namespace App\Http\Requests\Inbox;

use App\Support\Phone;
use Closure;
use Illuminate\Validation\Rule;

class UpdateContactRequest extends InboxRequest
{
    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'name' => ['sometimes', 'required', 'string', 'max:120'],
            'phone' => ['sometimes', 'nullable', 'string', 'max:20', function (string $attr, mixed $value, Closure $fail): void {
                if (filled($value) && Phone::normalizeBd((string) $value) === null) {
                    $fail(__('inbox.errors.invalid_phone'));
                }
            }],
            'email' => ['sometimes', 'nullable', 'email', 'max:255'],
            'address' => ['sometimes', 'nullable', 'string', 'max:500'],
            'district' => ['sometimes', 'nullable', 'string', 'max:100'],
            'area' => ['sometimes', 'nullable', 'string', 'max:100'],
            'notes' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'lead_stage' => ['sometimes', 'nullable', Rule::in(ListContactsRequest::LEAD_STAGES)],
            'custom_fields' => ['sometimes', 'array', 'max:30'],
            'custom_fields.*' => ['nullable', 'string', 'max:200'],
        ];
    }
}
