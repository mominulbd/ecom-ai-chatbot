<?php

declare(strict_types=1);

namespace App\Http\Requests\Workspace\Settings;

use App\Actions\Workspace\Settings\WorkspacePreferences;
use App\Services\Workspace\Districts;
use App\Support\Phone;
use App\Support\Tenancy\CurrentWorkspace;
use Closure;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Partial update of the workspace profile / preferences. Every field is optional (`sometimes`).
 * Owner and admin only.
 */
class UpdateWorkspaceSettingsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('manage-workspace') ?? false;
    }

    protected function prepareForValidation(): void
    {
        if ($this->has('remove_logo')) {
            $this->merge(['remove_logo' => $this->boolean('remove_logo')]);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $phone = static function (string $attribute, mixed $value, Closure $fail): void {
            if (filled($value) && ! Phone::isValidBd((string) $value)) {
                $fail(__('workspace.settings.validation.phone'));
            }
        };

        return [
            'name' => ['sometimes', 'required', 'string', 'min:2', 'max:80'],
            'slug' => ['sometimes', 'required', 'string', 'min:3', 'max:48', 'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/', Rule::unique('workspaces', 'slug')->ignore(CurrentWorkspace::id())],
            'business_type' => ['sometimes', 'nullable', Rule::in(WorkspacePreferences::BUSINESS_TYPES)],
            'phone' => ['sometimes', 'nullable', 'string', 'max:20', $phone],
            'timezone' => ['sometimes', 'required', Rule::in(WorkspacePreferences::TIMEZONES)],
            'default_locale' => ['sometimes', 'required', Rule::in(['bn', 'en'])],
            'logo' => ['sometimes', 'nullable', 'image', 'mimes:png,jpg,jpeg,webp', 'max:2048', 'dimensions:max_width=4096,max_height=4096'],
            'remove_logo' => ['sometimes', 'boolean'],

            'profile' => ['sometimes', 'array'],
            'profile.district' => ['nullable', Rule::in(Districts::codes())],
            'profile.address' => ['nullable', 'string', 'max:500'],
            'profile.postcode' => ['nullable', 'string', 'regex:/^[0-9০-৯]{4}$/u'],
            'profile.facebook_page' => ['nullable', 'string', 'max:255'],
            'profile.whatsapp' => ['nullable', 'string', 'max:20', $phone],
            'profile.email' => ['nullable', 'email', 'max:255'],
            'profile.dbid' => ['nullable', 'string', 'max:64'],
            'profile.trade_license' => ['nullable', 'string', 'max:64'],
            'profile.bin' => ['nullable', 'string', 'max:32'],

            'region' => ['sometimes', 'array'],
            'region.digits' => [Rule::in(WorkspacePreferences::DIGITS)],
            'region.time_format' => [Rule::in(WorkspacePreferences::TIME_FORMATS)],
            'region.date_format' => [Rule::in(WorkspacePreferences::DATE_FORMATS)],
            'region.currency_display' => [Rule::in(WorkspacePreferences::CURRENCY_DISPLAYS)],
            'region.week_start' => [Rule::in(WorkspacePreferences::WEEK_STARTS)],
            'region.weekend' => [Rule::in(WorkspacePreferences::WEEKENDS)],
            'region.ai_reply_languages' => ['array', 'min:1'],
            'region.ai_reply_languages.*' => [Rule::in(WorkspacePreferences::AI_LANGUAGES)],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function attributes(): array
    {
        return [
            'name' => __('workspace.settings.business.fields.name'),
            'slug' => __('workspace.settings.workspace.fields.slug'),
            'phone' => __('workspace.settings.business.fields.phone'),
            'logo' => __('workspace.settings.business.fields.logo'),
            'profile.whatsapp' => 'WhatsApp',
            'profile.email' => __('workspace.settings.business.fields.email'),
            'profile.postcode' => __('workspace.settings.business.fields.postcode'),
            'region.ai_reply_languages' => __('workspace.settings.region.ai_languages'),
        ];
    }
}
