<?php

declare(strict_types=1);

namespace App\Http\Requests\Couriers;

use Illuminate\Foundation\Http\FormRequest;

class ConsignmentActionRequest extends FormRequest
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
        return ['reason' => ['nullable', 'string', 'max:500']];
    }
}
