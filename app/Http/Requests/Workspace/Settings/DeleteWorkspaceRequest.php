<?php

declare(strict_types=1);

namespace App\Http\Requests\Workspace\Settings;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Delete the current workspace. Owner only; the workspace name must be typed to confirm.
 */
class DeleteWorkspaceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('owner-workspace') ?? false;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'confirm_name' => ['required', 'string', 'max:120'],
            'confirm_exported' => ['sometimes', 'accepted'],
        ];
    }
}
