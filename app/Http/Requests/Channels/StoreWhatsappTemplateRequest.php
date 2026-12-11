<?php

declare(strict_types=1);

namespace App\Http\Requests\Channels;

use App\Services\Meta\WhatsappTemplates;
use Illuminate\Validation\Rule;

/**
 * New WhatsApp template. `components` follows App\Services\Meta\WhatsappTemplates; Meta's review rules
 * (variables, examples, button mix) are checked by the action and reported per field.
 */
class StoreWhatsappTemplateRequest extends ChannelRequest
{
    protected function prepareForValidation(): void
    {
        // Multipart (header sample upload) sends components as JSON.
        if (is_string($this->input('components'))) {
            $this->merge(['components' => json_decode((string) $this->input('components'), true) ?? []]);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $l = WhatsappTemplates::LIMITS;

        return [
            'channel_id' => ['required', 'uuid'],
            'name' => ['required', 'string', 'max:'.$l['name'], 'regex:/^[a-z0-9_]+$/'],
            'language' => ['required', Rule::in(WhatsappTemplates::LANGUAGES)],
            'category' => ['required', Rule::in(['MARKETING', 'UTILITY'])],
            'allow_category_change' => ['sometimes', 'boolean'],
            'components' => ['required', 'array'],
            'components.header' => ['nullable', 'array'],
            'components.header.format' => ['nullable', Rule::in(['TEXT', 'IMAGE', 'VIDEO', 'DOCUMENT'])],
            'components.header.text' => ['nullable', 'string', 'max:'.$l['header_text']],
            'components.header.example' => ['nullable', 'string', 'max:'.$l['variable_value']],
            'components.body' => ['required', 'array'],
            'components.body.text' => ['required', 'string', 'max:'.$l['body']],
            'components.body.examples' => ['sometimes', 'array', 'max:50'],
            'components.body.examples.*' => ['required', 'string', 'max:'.$l['variable_value']],
            'components.footer' => ['nullable', 'array'],
            'components.footer.text' => ['nullable', 'string', 'max:'.$l['footer']],
            'components.buttons' => ['sometimes', 'array', 'max:'.$l['buttons']],
            'components.buttons.*.type' => ['required', Rule::in(['QUICK_REPLY', 'URL', 'PHONE_NUMBER', 'COPY_CODE'])],
            'components.buttons.*.text' => ['required_unless:components.buttons.*.type,COPY_CODE', 'nullable', 'string', 'max:'.$l['button_text']],
            'components.buttons.*.url' => ['required_if:components.buttons.*.type,URL', 'nullable', 'string', 'max:'.$l['url']],
            'components.buttons.*.example' => ['nullable', 'string', 'max:'.$l['variable_value']],
            'components.buttons.*.phone_number' => ['required_if:components.buttons.*.type,PHONE_NUMBER', 'nullable', 'string', 'max:20', 'regex:/^\+?\d{6,15}$/'],
            'header_sample' => ['nullable', 'file', 'max:102400'],
        ];
    }

    /**
     * The validated template fields in the shape WhatsappTemplateActions::create() takes (header_sample is a file).
     *
     * @return array{channel_id: string, name: string, language: string, category: string, allow_category_change: bool|null, components: array<string, mixed>}
     */
    public function payload(): array
    {
        return [
            'channel_id' => $this->validated('channel_id'),
            'name' => $this->validated('name'),
            'language' => $this->validated('language'),
            'category' => $this->validated('category'),
            'allow_category_change' => $this->validated('allow_category_change'),
            'components' => $this->validated('components'),
        ];
    }
}
