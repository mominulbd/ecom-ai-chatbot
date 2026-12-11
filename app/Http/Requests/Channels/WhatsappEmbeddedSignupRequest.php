<?php

declare(strict_types=1);

namespace App\Http\Requests\Channels;

class WhatsappEmbeddedSignupRequest extends ChannelRequest
{
    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'code' => ['required', 'string', 'max:2048'],
            'waba_id' => ['required', 'string', 'regex:/^\d+$/', 'max:64'],
            'phone_number_id' => ['required', 'string', 'regex:/^\d+$/', 'max:64'],
            'business_id' => ['nullable', 'string', 'regex:/^\d+$/', 'max:64'],
            'coexistence' => ['sometimes', 'boolean'],
        ];
    }
}
