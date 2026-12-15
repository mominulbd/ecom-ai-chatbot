<?php

declare(strict_types=1);

namespace App\Http\Requests\Workspace\Admin\Settings;

use App\Actions\Workspace\Admin\Settings\UpdatePlatformSettings;
use App\Models\User;
use App\Support\Platform\PlatformSetting;
use Illuminate\Foundation\Http\FormRequest;

/**
 * Save platform settings. Fields are the setting keys with dots replaced by underscores
 * (`fx_bdt_per_usd`, `llm_prices` …); only the fields sent are saved. Super Admin only.
 */
class UpdatePlatformSettingsRequest extends FormRequest
{
    public function authorize(): bool
    {
        $user = $this->user();

        return $user instanceof User && UpdatePlatformSettings::canEdit($user);
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $rules = ['reason' => ['required', 'string', 'min:5', 'max:500']];

        foreach (array_keys(PlatformSetting::registry()) as $key) {
            $field = PlatformSetting::field($key);
            foreach (PlatformSetting::rules($key, $field) as $attribute => $list) {
                $rules[$attribute] = $attribute === $field ? ['sometimes', ...$list] : $list;
            }
        }

        return $rules;
    }

    /**
     * @return array<string, string>
     */
    public function attributes(): array
    {
        $names = [];
        foreach (PlatformSetting::registry() as $key => $def) {
            $names[PlatformSetting::field($key)] = $def['label'];
        }

        return $names + [
            'llm_prices.*.model' => 'model',
            'llm_prices.*.input' => 'input price',
            'llm_prices.*.output' => 'output price',
            'llm_prices.*.cached_input' => 'cached input price',
            'llm_prices.*.audio_minute' => 'audio price',
        ];
    }

    /**
     * Validated values keyed by setting key.
     *
     * @return array<string, mixed>
     */
    public function settings(): array
    {
        $values = [];
        foreach (array_keys(PlatformSetting::registry()) as $key) {
            $field = PlatformSetting::field($key);
            if ($this->has($field)) {
                $values[$key] = $this->validated($field);
            }
        }

        return $values;
    }
}
