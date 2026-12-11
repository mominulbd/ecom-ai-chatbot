<?php

declare(strict_types=1);

namespace App\Http\Requests\Ai;

use App\Actions\Ai\TestLab;
use App\Enums\AiProvider;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** Create or update a Test Lab session (channel, provider override, simulated customer name). */
class TestSessionRequest extends FormRequest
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
            'channel' => ['sometimes', Rule::in(TestLab::CHANNELS)],
            'provider' => ['sometimes', 'nullable', Rule::enum(AiProvider::class)],
            'customer_name' => ['sometimes', 'nullable', 'string', 'max:80'],
        ];
    }
}
