<?php

declare(strict_types=1);

namespace App\Http\Requests\Ai;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Create (POST) or update (PATCH, partial) a Q&A knowledge item.
 */
class KnowledgeItemRequest extends FormRequest
{
    public function authorize(): bool
    {
        return (bool) $this->user()?->can('manage-workspace');
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $req = $this->isMethod('POST') ? 'required' : 'sometimes';

        return [
            'question' => [$req, 'string', 'min:2', 'max:500'],
            'answer' => [$req, 'string', 'min:1', 'max:4000'],
            'tags' => ['sometimes', 'array', 'max:10'],
            'tags.*' => ['string', 'max:40'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }
}
