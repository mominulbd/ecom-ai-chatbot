<?php

declare(strict_types=1);

namespace App\Http\Resources\Ai;

use App\Actions\Ai\UpdateAiSettings;
use App\Models\AiSetting;
use App\Services\Ai\Engine\Guardrails;
use App\Services\Ai\Engine\WorkingHours;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Workspace AI settings: persona, language policy, disclosure, provider + model tier, behaviour rules, guardrails /
 * handoff rules, working hours and the per-channel AI switches.
 *
 * @mixin AiSetting
 */
class AiSettingsResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $channels = array_merge(['messenger' => true, 'instagram' => true, 'whatsapp' => true], (array) ($this->channels ?? []));

        return [
            'id' => (string) $this->id,
            'enabled' => (bool) $this->enabled,
            'provider' => $this->provider?->value,
            'model_tier' => $this->model_tier->value,
            'business_name' => (string) $this->business_name,
            'business_type' => $this->business_type,
            'business_description' => $this->business_description,
            'assistant_name' => $this->assistant_name,
            'avatar_url' => UpdateAiSettings::avatarUrl($this->avatar_path),
            'tone' => $this->tone->value,
            'honorific' => $this->honorific->value,
            'reply_language' => $this->reply_language->value,
            'greeting' => $this->greeting,
            'custom_instructions' => $this->custom_instructions,
            'disclosure_text' => (string) $this->disclosure_text,
            'disclosure_enabled' => $this->disclosure_enabled !== false,
            'rules' => array_values((array) ($this->rules ?? [])),
            'guardrails' => Guardrails::normalize($this->guardrails),
            'working_hours' => WorkingHours::normalize($this->working_hours),
            'voice_notes_enabled' => (bool) $this->voice_notes_enabled,
            'comments_enabled' => (bool) $this->comments_enabled,
            'channels' => [
                'messenger' => (bool) $channels['messenger'],
                'instagram' => (bool) $channels['instagram'],
                'whatsapp' => (bool) $channels['whatsapp'],
            ],
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
