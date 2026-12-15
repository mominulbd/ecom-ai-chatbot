<?php

declare(strict_types=1);

namespace App\Http\Requests\Workspace\Admin\Evals;

use App\Services\Evals\EvalCaseData;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

/**
 * Import eval cases into a set from JSON text (`payload`): a list of cases or an export object.
 */
class ImportEvalCasesRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('platform-admin') ?? false;
    }

    protected function prepareForValidation(): void
    {
        $decoded = EvalCaseData::decode((string) $this->input('payload', ''));
        $this->merge(['cases' => $decoded['cases'] ?? [], 'payload_valid' => $decoded !== null]);
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'payload' => ['required', 'string', 'max:2000000'],
            'replace' => ['boolean'],
            ...EvalCaseData::rules('cases'),
            'cases' => ['array', 'min:1', 'max:'.EvalCaseData::MAX_CASES],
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
}
