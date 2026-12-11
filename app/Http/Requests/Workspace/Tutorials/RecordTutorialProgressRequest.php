<?php

declare(strict_types=1);

namespace App\Http\Requests\Workspace\Tutorials;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Tutorial watch progress (any member).
 */
class RecordTutorialProgressRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'position_sec' => ['required', 'integer', 'min:0', 'max:86400'],
            'completed' => ['sometimes', 'nullable', 'boolean'],
        ];
    }
}
