<?php

declare(strict_types=1);

namespace App\Http\Requests\Ai;

use Illuminate\Foundation\Http\FormRequest;

/** Knowledge search preview (what the AI would retrieve). */
class SearchKnowledgeRequest extends FormRequest
{
    public function authorize(): bool
    {
        return (bool) $this->user()?->can('access-workspace');
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'query' => ['required', 'string', 'min:1', 'max:500'],
            'limit' => ['sometimes', 'integer', 'min:1', 'max:20'],
        ];
    }
}
