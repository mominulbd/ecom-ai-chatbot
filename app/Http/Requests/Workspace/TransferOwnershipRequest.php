<?php

declare(strict_types=1);

namespace App\Http\Requests\Workspace;

use App\Models\Membership;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class TransferOwnershipRequest extends FormRequest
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
            /** Membership id of the new owner (a member of this workspace). */
            'member_id' => ['required', 'uuid', Rule::exists('workspace_user', 'id')->where('workspace_id', CurrentWorkspace::id())],
            /** Type the workspace name to confirm. */
            'confirm_name' => ['required', 'string', Rule::in([CurrentWorkspace::get()->name])],
        ];
    }

    public function target(): Membership
    {
        return Membership::query()->where('workspace_id', CurrentWorkspace::id())->whereKey($this->validated('member_id'))->firstOrFail();
    }
}
