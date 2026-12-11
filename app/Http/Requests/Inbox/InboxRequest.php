<?php

declare(strict_types=1);

namespace App\Http\Requests\Inbox;

use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Exists;

/**
 * Base (and plain read/action request) for inbox routes: every workspace member may use the inbox; `isManager()` = owner/admin.
 */
class InboxRequest extends FormRequest
{
    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [];
    }

    public function authorize(): bool
    {
        return CurrentWorkspace::role() !== null;
    }

    protected function isManager(): bool
    {
        return CurrentWorkspace::role()?->canManageWorkspace() === true;
    }

    protected function existsInWorkspace(string $table): Exists
    {
        return Rule::exists($table, 'id')->where('workspace_id', CurrentWorkspace::id());
    }

    /**
     * @return array<string, mixed>
     */
    protected function pageRules(): array
    {
        return ['per_page' => ['sometimes', 'integer', 'min:1', 'max:100'], 'cursor' => ['sometimes', 'nullable', 'string']];
    }
}
