<?php

declare(strict_types=1);

namespace App\Http\Requests\Workspace\Admin\Evals;

use App\Services\Evals\EvalCaseData;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

/**
 * Create an eval set; `payload` optionally carries cases as JSON (a list, or an export with "cases").
 */
class StoreEvalSetRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('platform-admin') ?? false;
    }

    protected function prepareForValidation(): void
    {
        $payload = $this->input('payload');
        if (is_string($payload) && trim($payload) !== '') {
            $decoded = EvalCaseData::decode($payload);
            $this->merge(['payload_valid' => $decoded !== null]);
            if ($decoded !== null) {
                $this->merge(['cases' => $decoded['cases']]);
            }
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:1000'],
            'payload' => ['nullable', 'string', 'max:2000000'],
            ...EvalCaseData::rules('cases'),
        ];
    }

    /**
     * @return list<\Closure(Validator): void>
     */
    public function after(): array
    {
        return [function (Validator $v): void {
            if ($this->input('payload_valid') === false) {
                $v->errors()->add('payload', 'The file is not valid eval JSON: expected a list of cases or an object with a "cases" list.');
            }
        }];
    }

    /**
     * @return array{name: string, description: string|null, cases: list<array<string, mixed>>}
     */
    public function setData(): array
    {
        return [
            'name' => (string) $this->validated('name'),
            'description' => $this->validated('description'),
            'cases' => array_values((array) ($this->validated('cases') ?? [])),
        ];
    }
}
