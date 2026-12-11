<?php

declare(strict_types=1);

namespace App\Http\Requests\Analytics;

use App\Services\Analytics\Period;
use Closure;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * Period + filters shared by every analytics endpoint (web and /api/v1).
 */
class AnalyticsFilterRequest extends FormRequest
{
    public function authorize(): bool
    {
        return (bool) $this->user()?->can('manage-workspace');
    }

    protected function prepareForValidation(): void
    {
        if (is_string($channels = $this->input('channels'))) {
            $this->merge(['channels' => array_values(array_filter(explode(',', $channels)))]);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            /** today | 7d | 30d | 90d | month | custom (default 30d; `month` = this calendar month). */
            'preset' => ['nullable', Rule::in(Period::PRESETS)],
            /** Custom range start (Y-m-d, workspace timezone). */
            'from' => ['nullable', 'date_format:Y-m-d', 'required_with:to'],
            /** Custom range end (Y-m-d, inclusive). At most 366 days after `from`. */
            'to' => ['nullable', 'date_format:Y-m-d', 'required_with:from', 'after_or_equal:from'],
            /** Include the previous period for deltas and the dashed comparison line (default true). */
            'compare' => ['nullable', 'boolean'],
            /** Channel filter (array or comma list): messenger, fb_comments, instagram, whatsapp, tiktok. */
            'channels' => ['nullable', 'array'],
            'channels.*' => ['string', Rule::in(Period::CHANNELS)],
            /** Team section: narrow the KPIs to one agent. */
            'agent_id' => ['nullable', 'uuid'],
        ];
    }

    /**
     * @return list<Closure(Validator): void>
     */
    public function after(): array
    {
        return [function (Validator $validator): void {
            if ($this->filled(['from', 'to']) && strtotime((string) $this->input('to')) - strtotime((string) $this->input('from')) > 366 * 86400) {
                $validator->errors()->add('to', __('analytics.validation.range_too_long'));
            }
        }];
    }

    /**
     * The validated filters in the shape Period::fromInput() reads.
     *
     * @return array{preset: string|null, from: string|null, to: string|null, compare: bool|string|null, channels: list<string>|null, agent_id: string|null}
     */
    public function filters(?string $defaultPreset = null): array
    {
        $preset = $this->validated('preset');
        $from = $this->validated('from');
        if (empty($preset) && empty($from) && $defaultPreset !== null) {
            $preset = $defaultPreset;
        }

        return [
            'preset' => $preset,
            'from' => $from,
            'to' => $this->validated('to'),
            'compare' => $this->validated('compare'),
            'channels' => $this->validated('channels'),
            'agent_id' => $this->validated('agent_id'),
        ];
    }
}
