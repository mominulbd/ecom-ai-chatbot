<?php

declare(strict_types=1);

namespace App\Http\Requests\Ai;

use App\Actions\Ai\AvailableProviders;
use App\Enums\AiTone;
use App\Enums\Honorific;
use App\Enums\ModelTier;
use App\Enums\ReplyLanguage;
use App\Services\Ai\Engine\Guardrails;
use App\Services\Ai\Engine\WorkingHours;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * Partial update of the AI settings (owner/admin). `provider` must have an API key on the platform (null = platform
 * default order).
 */
class UpdateAiSettingsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return (bool) $this->user()?->can('manage-workspace');
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $time = ['nullable', 'date_format:H:i'];

        return [
            'enabled' => ['sometimes', 'boolean'],
            'provider' => ['sometimes', 'nullable', 'string', Rule::in(app(AvailableProviders::class)->configured())],
            'model_tier' => ['sometimes', Rule::enum(ModelTier::class)],
            'business_name' => ['sometimes', 'required', 'string', 'max:80'],
            'business_type' => ['sometimes', 'nullable', 'string', 'max:60'],
            'business_description' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'assistant_name' => ['sometimes', 'nullable', 'string', 'max:60'],
            'avatar' => ['sometimes', 'nullable', 'image', 'max:2048'],
            'remove_avatar' => ['sometimes', 'boolean'],
            'tone' => ['sometimes', Rule::enum(AiTone::class)],
            'honorific' => ['sometimes', Rule::enum(Honorific::class)],
            'reply_language' => ['sometimes', Rule::enum(ReplyLanguage::class)],
            'greeting' => ['sometimes', 'nullable', 'string', 'max:500'],
            'custom_instructions' => ['sometimes', 'nullable', 'string', 'max:4000'],
            'disclosure_text' => ['sometimes', 'required', 'string', 'min:10', 'max:300'],
            'disclosure_enabled' => ['sometimes', 'boolean'],
            'voice_notes_enabled' => ['sometimes', 'boolean'],
            'comments_enabled' => ['sometimes', 'boolean'],
            'channels' => ['sometimes', 'array'],
            'channels.messenger' => ['sometimes', 'boolean'],
            'channels.instagram' => ['sometimes', 'boolean'],
            'channels.whatsapp' => ['sometimes', 'boolean'],
            'rules' => ['sometimes', 'array', 'max:30'],
            'rules.*.id' => ['nullable', 'string', 'max:64'],
            'rules.*.when' => ['required', 'string', 'max:300'],
            'rules.*.then' => ['required', 'string', 'max:500'],
            'rules.*.enabled' => ['sometimes', 'boolean'],
            'guardrails' => ['sometimes', 'array'],
            'guardrails.allowed_topics' => ['sometimes', 'array', 'max:20'],
            'guardrails.allowed_topics.*' => ['string', 'max:80'],
            'guardrails.blocked_topics' => ['sometimes', 'array', 'max:20'],
            'guardrails.blocked_topics.*' => ['string', 'max:80'],
            'guardrails.decline_message' => ['sometimes', 'nullable', 'string', 'max:300'],
            'guardrails.hide_prices_in_comments' => ['sometimes', 'boolean'],
            'guardrails.max_discount_percent' => ['sometimes', 'integer', 'min:0', 'max:50'],
            'guardrails.handoff_keywords' => ['sometimes', 'array', 'max:30'],
            'guardrails.handoff_keywords.*' => ['string', 'max:60'],
            'guardrails.human_approval_above_minor' => ['sometimes', 'nullable', 'integer', 'min:0'],
            'guardrails.escalation' => ['sometimes', Rule::in(Guardrails::ESCALATION_LEVELS)],
            'guardrails.confidence_threshold' => ['sometimes', 'nullable', 'numeric', 'min:0', 'max:1'],
            'guardrails.handoff_on_angry' => ['sometimes', 'boolean'],
            'guardrails.handoff_on_complaint' => ['sometimes', 'boolean'],
            'guardrails.handoff_on_low_confidence' => ['sometimes', 'boolean'],
            'guardrails.auto_return_minutes' => ['sometimes', 'nullable', 'integer', 'min:1', 'max:1440'],
            'working_hours' => ['sometimes', 'array'],
            'working_hours.enabled' => ['sometimes', 'boolean'],
            'working_hours.away_mode' => ['sometimes', Rule::in(['ai_continues', 'away_message'])],
            'working_hours.away_message' => ['sometimes', 'nullable', 'string', 'max:500'],
            'working_hours.days' => ['sometimes', 'array'],
            'working_hours.days.*' => ['array'],
            'working_hours.days.*.open' => ['sometimes', 'boolean'],
            'working_hours.days.*.start' => $time,
            'working_hours.days.*.end' => $time,
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $v): void {
            foreach (array_keys((array) $this->input('working_hours.days', [])) as $day) {
                if (! in_array($day, WorkingHours::DAYS, true)) {
                    $v->errors()->add('working_hours.days', __('validation.in', ['attribute' => 'day']));
                }
            }
        });
    }

    /**
     * @return array<string, mixed>
     */
    public function settings(): array
    {
        return collect($this->validated())->except(['avatar'])->all();
    }
}
