<?php

declare(strict_types=1);

namespace App\Http\Requests\Channels;

use App\Enums\WaTemplateStatus;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

class ListWhatsappTemplatesRequest extends ChannelRequest
{
    public function authorize(): bool
    {
        return Gate::allows('access-workspace');
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'channel_id' => ['nullable', 'uuid'],
            'status' => ['nullable', Rule::in(array_column(WaTemplateStatus::cases(), 'value'))],
            'search' => ['nullable', 'string', 'max:100'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
            'cursor' => ['nullable', 'string'],
        ];
    }
}
