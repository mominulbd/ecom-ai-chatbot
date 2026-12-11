<?php

declare(strict_types=1);

namespace App\Http\Requests\Ai;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Upload a knowledge document (PDF, TXT, Markdown or CSV; max ai-engine.knowledge.max_upload_kb).
 */
class UploadKnowledgeDocumentRequest extends FormRequest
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
        return [
            'file' => ['required', 'file', 'mimes:pdf,txt,md,csv', 'max:'.(int) config('ai-engine.knowledge.max_upload_kb', 20480)],
            'title' => ['nullable', 'string', 'max:200'],
        ];
    }
}
