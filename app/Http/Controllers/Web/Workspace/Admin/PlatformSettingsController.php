<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Workspace\Admin;

use App\Actions\Workspace\Admin\Settings\UpdatePlatformSettings;
use App\Http\Requests\Workspace\Admin\Settings\UpdatePlatformSettingsRequest;
use App\Models\User;
use App\Services\Workspace\AdminStats;
use App\Support\Platform\PlatformSetting;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Inertia\Response;

/**
 * Admin → Platform settings (Figma 40:34154): LLM price table, FX rate, VAT + seller BIN, WhatsApp
 * onboarding cap. Typed registry in config/platform_settings.php; edits need Super Admin and a reason.
 */
class PlatformSettingsController extends AdminController
{
    public function index(Request $request): Response
    {
        return AdminStats::platform(function () use ($request): Response {
            // Until the platform settings migration has run, show the defaults with an empty history.
            $ready = Schema::hasTable('platform_settings');
            $rows = ! $ready ? collect() : DB::table('platform_settings as s')->leftJoin('users as u', 'u.id', '=', 's.updated_by')
                ->get(['s.key', 's.updated_at', 'u.name as updated_by'])->keyBy('key');

            $settings = [];
            foreach (PlatformSetting::registry() as $key => $def) {
                $row = $rows->get($key);
                $settings[] = [
                    'key' => $key,
                    'field' => PlatformSetting::field($key),
                    'group' => $def['group'],
                    'type' => $def['type'],
                    'label' => $def['label'],
                    'hint' => $def['hint'] ?? null,
                    'value' => PlatformSetting::value($key),
                    'default' => PlatformSetting::default($key),
                    'is_default' => $row === null,
                    'updated_at' => $row?->updated_at ? Carbon::parse($row->updated_at)->toIso8601String() : null,
                    'updated_by' => $row?->updated_by,
                ];
            }

            $history = ! $ready ? [] : DB::table('platform_setting_changes as c')->leftJoin('users as u', 'u.id', '=', 'c.changed_by')
                ->when(filled($request->query('key')), fn ($q) => $q->where('c.key', (string) $request->query('key')))
                ->orderByDesc('c.created_at')->limit(50)
                ->get(['c.id', 'c.key', 'c.before', 'c.after', 'c.reason', 'c.created_at', 'u.name as actor_name', 'u.email as actor_email'])
                ->map(fn (object $c): array => [
                    'id' => $c->id,
                    'key' => $c->key,
                    'label' => PlatformSetting::registry()[$c->key]['label'] ?? $c->key,
                    'changes' => $this->describe($c->key, self::decode($c->before), self::decode($c->after)),
                    'reason' => $c->reason,
                    'actor' => $c->actor_name ? ['name' => $c->actor_name, 'email' => $c->actor_email] : null,
                    'created_at' => Carbon::parse($c->created_at)->toIso8601String(),
                ])->all();

            /** @var User $user */
            $user = $request->user();

            return $this->render('admin/settings/index', [
                'groups' => config('platform_settings.groups'),
                'settings' => $settings,
                'history' => $history,
                'can_edit' => UpdatePlatformSettings::canEdit($user),
            ]);
        });
    }

    public function update(UpdatePlatformSettingsRequest $request, UpdatePlatformSettings $action): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        $changed = AdminStats::platform(fn (): array => $action->handle($user, $request->settings(), (string) $request->validated('reason')));

        return back()->with('toast', $changed === []
            ? ['type' => 'info', 'message' => __('admin_settings.unchanged')]
            : trans_choice('admin_settings.saved', count($changed), ['count' => count($changed)]));
    }

    private static function decode(mixed $value): mixed
    {
        return is_string($value) ? json_decode($value, true) : $value;
    }

    /**
     * Human-readable before → after lines for the history list.
     *
     * @return list<string>
     */
    private function describe(string $key, mixed $before, mixed $after): array
    {
        $type = PlatformSetting::registry()[$key]['type'] ?? 'string';

        if ($type !== 'price_table') {
            return [self::scalar($before).' → '.self::scalar($after)];
        }

        $old = collect(is_array($before) ? $before : [])->keyBy('model');
        $new = collect(is_array($after) ? $after : [])->keyBy('model');
        $lines = [];

        foreach ($new as $model => $row) {
            $prev = $old->get($model);
            if ($prev === null) {
                $lines[] = "Added {$model}";

                continue;
            }
            foreach (['input' => 'input', 'output' => 'output', 'cached_input' => 'cached', 'audio_minute' => 'audio/min'] as $field => $label) {
                if (($prev[$field] ?? null) != ($row[$field] ?? null)) {
                    $lines[] = "{$model} {$label} ".self::usd($prev[$field] ?? null).' → '.self::usd($row[$field] ?? null);
                }
            }
        }

        foreach ($old->keys()->diff($new->keys()) as $model) {
            $lines[] = "Removed {$model}";
        }

        return $lines;
    }

    private static function scalar(mixed $value): string
    {
        return match (true) {
            $value === null || $value === '' => '—',
            is_float($value) || is_int($value) => rtrim(rtrim(number_format((float) $value, 4, '.', ','), '0'), '.'),
            default => (string) json_encode($value),
        };
    }

    private static function usd(mixed $value): string
    {
        return $value === null ? '—' : '$'.rtrim(rtrim(number_format((float) $value, 4, '.', ''), '0'), '.');
    }
}
