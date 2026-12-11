<?php

declare(strict_types=1);

namespace App\Actions\Ai;

use App\Models\AiSetting;
use App\Models\User;
use App\Services\Ai\Engine\Guardrails;
use App\Services\Ai\Engine\WorkingHours;
use App\Support\Audit;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * Updates the workspace AI settings (persona, provider/model, behaviour rules, handoff rules, working hours,
 * per-channel switches). Partial updates: only the given keys change; guardrails / working hours / channels are
 * merged into the stored values.
 */
final class UpdateAiSettings
{
    public function __construct(private readonly EnsureAiSettings $ensure) {}

    /**
     * @param  array<string, mixed>  $data  validated (UpdateAiSettingsRequest)
     */
    public function handle(User $actor, array $data, ?UploadedFile $avatar = null): AiSetting
    {
        $s = $this->ensure->handle();

        $plain = Arr::only($data, [
            'enabled', 'provider', 'model_tier', 'business_name', 'business_type', 'business_description', 'assistant_name',
            'tone', 'honorific', 'reply_language', 'custom_instructions', 'greeting', 'disclosure_text', 'disclosure_enabled',
            'voice_notes_enabled', 'comments_enabled',
        ]);
        $s->fill($plain);

        if (array_key_exists('guardrails', $data)) {
            $s->guardrails = Guardrails::normalize(array_merge(Guardrails::normalize($s->guardrails), (array) $data['guardrails']));
        }
        if (array_key_exists('working_hours', $data)) {
            $current = WorkingHours::normalize($s->working_hours);
            $incoming = (array) $data['working_hours'];
            $incoming['days'] = array_replace_recursive($current['days'], (array) ($incoming['days'] ?? []));
            $s->working_hours = WorkingHours::normalize(array_merge($current, $incoming));
        }
        if (array_key_exists('channels', $data)) {
            $s->channels = array_merge((array) $s->channels, array_map('boolval', (array) $data['channels']));
        }
        if (array_key_exists('rules', $data)) {
            $s->rules = array_values(array_map(fn (array $r): array => [
                'id' => (string) ($r['id'] ?? Str::uuid7()),
                'when' => trim((string) $r['when']),
                'then' => trim((string) $r['then']),
                'enabled' => (bool) ($r['enabled'] ?? true),
            ], array_filter((array) $data['rules'], 'is_array')));
        }

        if ($avatar !== null) {
            $disk = config('filesystems.default') === 'local' ? 'public' : (string) config('filesystems.default');
            if ($s->avatar_path) {
                Storage::disk($disk)->delete($s->avatar_path);
            }
            $s->avatar_path = (string) $avatar->store('ai-avatars/'.$s->workspace_id, $disk);
        } elseif (($data['remove_avatar'] ?? false) && $s->avatar_path) {
            $s->avatar_path = null;
        }

        $changed = array_keys($s->getDirty());
        $s->updated_by = $actor->id;
        $s->save();

        if ($changed !== []) {
            Audit::record('ai.settings_updated', $s, ['fields' => $changed]);
        }

        return $s;
    }

    public static function avatarUrl(?string $path): ?string
    {
        if (blank($path)) {
            return null;
        }
        $disk = config('filesystems.default') === 'local' ? 'public' : (string) config('filesystems.default');

        return Storage::disk($disk)->url((string) $path);
    }
}
