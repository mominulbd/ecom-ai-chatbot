<?php

declare(strict_types=1);

namespace App\Http\Requests\Workspace\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Start a support session (Figma 34:127407): reason required, optional ticket, mode and duration.
 */
class StartImpersonationRequest extends FormRequest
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
            'reason' => ['required', 'string', 'min:10', 'max:500'],
            'ticket_ref' => ['nullable', 'string', 'max:120'],
            'mode' => ['nullable', Rule::in(['read_only', 'write'])],
            'duration_min' => ['nullable', 'integer', Rule::in([15, 30, 60])],
        ];
    }

    /**
     * The validated input in the shape Impersonation::start() takes.
     *
     * @return array{reason: string, ticket_ref: string|null, mode: string|null, duration_min: int|null}
     */
    public function payload(): array
    {
        return [
            'reason' => $this->validated('reason'),
            'ticket_ref' => $this->validated('ticket_ref'),
            'mode' => $this->validated('mode'),
            'duration_min' => $this->validated('duration_min'),
        ];
    }
}
