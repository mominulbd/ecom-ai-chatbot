<?php

declare(strict_types=1);

namespace App\Http\Resources\Workspace;

use App\Models\Tutorial;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Carbon;

/**
 * A published video tutorial with the viewer's progress (when queried through ListTutorials).
 *
 * @mixin Tutorial
 */
class TutorialResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $position = $this->getAttribute('progress_position_sec');
        $completedAt = $this->getAttribute('progress_completed_at');
        $locale = app()->getLocale();

        return [
            'id' => $this->id,
            'slug' => $this->slug,
            'title' => $locale === 'en' ? $this->title_en : $this->title_bn,
            'title_bn' => $this->title_bn,
            'title_en' => $this->title_en,
            'description' => $locale === 'en' ? $this->description_en : $this->description_bn,
            'category' => $this->category,
            'video_provider' => $this->video_provider->value,
            'video_url' => $this->video_url,
            /** Embeddable player URL (YouTube nocookie embed for YouTube videos). */
            'embed_url' => self::embedUrl($this->video_provider->value, $this->video_url),
            'thumbnail_url' => $this->thumbnail_url,
            'duration_sec' => $this->duration_sec,
            'position' => $this->position,
            'placement_key' => $this->placement_key,
            'is_new' => $this->is_new_until !== null && $this->is_new_until->isFuture(),
            'progress' => [
                'position_sec' => $position === null ? 0 : (int) $position,
                'percent' => $this->duration_sec > 0 && $position !== null ? (int) min(100, round(((int) $position) / $this->duration_sec * 100)) : 0,
                'completed' => $completedAt !== null,
                'completed_at' => $completedAt === null ? null : Carbon::parse($completedAt)->toIso8601String(),
            ],
        ];
    }

    public static function embedUrl(string $provider, string $url): string
    {
        if ($provider !== 'youtube') {
            return $url;
        }

        $id = null;
        if (preg_match('~(?:youtu\.be/|youtube(?:-nocookie)?\.com/(?:embed/|watch\?v=|shorts/))([A-Za-z0-9_-]{6,64})~', $url, $m) === 1) {
            $id = $m[1];
        }

        return $id === null ? $url : 'https://www.youtube-nocookie.com/embed/'.$id.'?rel=0&modestbranding=1&cc_load_policy=1&cc_lang_pref=bn';
    }
}
