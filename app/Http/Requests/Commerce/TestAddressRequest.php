<?php

declare(strict_types=1);

namespace App\Http\Requests\Commerce;

use Illuminate\Foundation\Http\FormRequest;

class TestAddressRequest extends FormRequest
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
        return ['address' => ['required', 'string', 'max:500']];
    }
}
