<?php

declare(strict_types=1);

namespace App\Http\Requests\Inbox;

use App\Models\Tag;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Validation\Rule;

/**
 * Any member may create a tag (inline "+ add"); renaming / recolouring / deleting needs owner or admin.
 */
class TagRequest extends InboxRequest
{
    public function authorize(): bool
    {
        return parent::authorize() && ($this->isMethod('POST') || $this->isManager());
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        if ($this->isMethod('DELETE')) {
            return [];
        }
        $tag = $this->route('tag');
        $unique = Rule::unique('tags', 'name')->where('workspace_id', CurrentWorkspace::id());
        if ($tag instanceof Tag) {
            $unique->ignore($tag->id);
        }

        return [
            'name' => [$this->isMethod('POST') ? 'required' : 'sometimes', 'string', 'max:40', $unique],
            'color' => ['sometimes', 'nullable', 'regex:/^#[0-9A-Fa-f]{6}$/'],
        ];
    }
}
