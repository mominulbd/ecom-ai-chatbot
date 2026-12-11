<?php

declare(strict_types=1);

namespace App\Services\Channels;

use App\Models\MediaAsset;
use Illuminate\Support\Facades\Storage;

/**
 * Disk + URL helpers for channel media (inbound downloads, template header samples).
 */
class MediaStore
{
    /** Disk for channel media (same rule as inbox attachments: the public disk when the default is local). */
    public static function disk(): string
    {
        $default = (string) config('filesystems.default');

        return $default === 'local' ? 'public' : $default;
    }

    /** Long-lived URL stored in messages.content (what the inbox renders). */
    public static function publicUrl(MediaAsset $asset): string
    {
        return Storage::disk($asset->disk)->url($asset->storage_key);
    }

    public static function bucket(string $disk): string
    {
        return (string) (config("filesystems.disks.{$disk}.bucket") ?: $disk);
    }

    /** A URL Meta (or the browser) can fetch: temporary for private object storage, public otherwise. */
    public static function url(MediaAsset $asset, int $minutes = 60): string
    {
        $disk = Storage::disk($asset->disk);
        if (config("filesystems.disks.{$asset->disk}.driver") === 's3') {
            return $disk->temporaryUrl($asset->storage_key, now()->addMinutes($minutes));
        }

        return $disk->url($asset->storage_key);
    }

    public static function extensionFor(?string $mime): string
    {
        return match (true) {
            $mime === null => 'bin',
            str_contains($mime, 'jpeg') => 'jpg',
            str_contains($mime, 'png') => 'png',
            str_contains($mime, 'webp') => 'webp',
            str_contains($mime, 'gif') => 'gif',
            str_contains($mime, 'mp4') => 'mp4',
            str_contains($mime, 'ogg') => 'ogg',
            str_contains($mime, 'mpeg') => 'mp3',
            str_contains($mime, 'aac') => 'aac',
            str_contains($mime, 'amr') => 'amr',
            str_contains($mime, 'pdf') => 'pdf',
            default => 'bin',
        };
    }
}
