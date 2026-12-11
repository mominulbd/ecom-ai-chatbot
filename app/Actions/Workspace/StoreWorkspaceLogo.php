<?php

declare(strict_types=1);

namespace App\Actions\Workspace;

use App\Models\Workspace;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

/**
 * Stores an uploaded workspace logo on the public disk and returns its URL.
 */
final class StoreWorkspaceLogo
{
    public const string DISK = 'public';

    public function handle(Workspace $workspace, UploadedFile $file): string
    {
        $path = $file->storePublicly('workspace-logos/'.$workspace->getKey(), self::DISK);

        return Storage::disk(self::DISK)->url((string) $path);
    }
}
