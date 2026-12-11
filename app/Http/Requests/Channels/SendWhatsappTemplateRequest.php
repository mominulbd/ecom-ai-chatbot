<?php

declare(strict_types=1);

namespace App\Http\Requests\Channels;

use Illuminate\Support\Facades\Gate;

/**
 * Inbox "Send template" (any member who can reply).
 */
class SendWhatsappTemplateRequest extends ChannelRequest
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
            'template_id' => ['required', 'uuid'],
            'parameters' => ['sometimes', 'array'],
            'parameters.header' => ['sometimes', 'array', 'max:1'],
            'parameters.header.*' => ['required', 'string', 'max:1024'],
            'parameters.body' => ['sometimes', 'array', 'max:50'],
            'parameters.body.*' => ['required', 'string', 'max:1024'],
            'parameters.buttons' => ['sometimes', 'array', 'max:10'],
            'parameters.buttons.*.index' => ['required', 'integer', 'min:0', 'max:9'],
            'parameters.buttons.*.value' => ['required', 'string', 'max:2000'],
            'client_message_id' => ['nullable', 'string', 'max:64'],
        ];
    }
}
