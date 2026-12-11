<?php

declare(strict_types=1);

namespace App\Http\Requests\Workspace\Admin;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Suspend / unsuspend a tenant: a reason is required and audited.
 */
class TenantStatusRequest extends FormRequest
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
            'reason' => ['required', 'string', 'min:5', 'max:500'],
        ];
    }
}
