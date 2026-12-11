<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Settings;

use App\Models\User;
use App\Models\Workspace;
use App\Support\Audit;
use App\Support\Phone;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/**
 * Partial update of the workspace profile and preferences (business profile, workspace, language & region).
 * Only the keys present in `$data` change. Validated by UpdateWorkspaceSettingsRequest.
 */
final class UpdateWorkspaceSettings
{
    /** Columns on `workspaces` that may be changed here. */
    private const array COLUMNS = ['name', 'slug', 'business_type', 'phone', 'timezone', 'default_locale'];

    /**
     * @param  array<string, mixed>  $data
     */
    public function handle(Workspace $workspace, User $actor, array $data): Workspace
    {
        return DB::transaction(function () use ($workspace, $data): Workspace {
            $before = Arr::only($workspace->getAttributes(), self::COLUMNS);
            $settings = $workspace->settings;

            $columns = Arr::only($data, self::COLUMNS);

            if (array_key_exists('phone', $columns)) {
                $columns['phone'] = filled($columns['phone']) ? Phone::normalizeBd((string) $columns['phone']) : null;
            }

            $workspace->fill($columns);

            if (isset($data['profile']) && is_array($data['profile'])) {
                $profile = array_replace(WorkspacePreferences::profile($workspace), Arr::only($data['profile'], WorkspacePreferences::PROFILE_KEYS));

                if (filled($profile['whatsapp'] ?? null)) {
                    $profile['whatsapp'] = Phone::normalizeBd((string) $profile['whatsapp']);
                }

                $settings['profile'] = array_map(static fn ($v) => $v === '' ? null : $v, $profile);
            }

            if (isset($data['region']) && is_array($data['region'])) {
                $region = array_replace(WorkspacePreferences::region($workspace), Arr::only($data['region'], array_keys(WorkspacePreferences::defaults())));

                if (isset($region['ai_reply_languages'])) {
                    $region['ai_reply_languages'] = array_values(array_intersect(WorkspacePreferences::AI_LANGUAGES, (array) $region['ai_reply_languages']));
                }

                $settings['region'] = $region;
            }

            if (($data['remove_logo'] ?? false) === true) {
                $this->deleteLogo($workspace);
                $workspace->logo_url = null;
            }

            if (($data['logo'] ?? null) instanceof UploadedFile) {
                $this->deleteLogo($workspace);
                $workspace->logo_url = $this->storeLogo($workspace, $data['logo']);
            }

            $workspace->settings = $settings;
            $dirty = array_keys($workspace->getDirty());
            $workspace->save();

            if ($dirty !== []) {
                Audit::record('workspace.settings_updated', $workspace, [
                    'fields' => $dirty,
                    'from' => Arr::only($before, $dirty),
                    'to' => Arr::only($workspace->only(self::COLUMNS), $dirty),
                ], workspaceId: $workspace->id);
            }

            return $workspace->refresh();
        });
    }

    /** Public disk for logos: the default disk unless it is the private local disk. */
    public static function disk(): string
    {
        $default = (string) config('filesystems.default');

        return $default === 'local' ? 'public' : $default;
    }

    private function storeLogo(Workspace $workspace, UploadedFile $file): string
    {
        $path = $file->storePublicly('workspaces/'.$workspace->id.'/logo', ['disk' => self::disk()]);

        return Storage::disk(self::disk())->url((string) $path);
    }

    private function deleteLogo(Workspace $workspace): void
    {
        if ($workspace->logo_url === null) {
            return;
        }

        $marker = 'workspaces/'.$workspace->id.'/logo/';
        $position = strpos($workspace->logo_url, $marker);

        if ($position !== false) {
            Storage::disk(self::disk())->delete(substr($workspace->logo_url, $position));
        }
    }
}
