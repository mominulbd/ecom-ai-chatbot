<?php

declare(strict_types=1);

namespace App\Actions\Commerce;

use App\Enums\MediaKind;
use App\Enums\MediaStatus;
use App\Models\MediaAsset;
use App\Models\Product;
use App\Models\ProductImage;
use App\Models\User;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * Stores a product image on S3 (MinIO / R2) as a MediaAsset; attaches it to `$product` when given.
 */
final class UploadProductImage
{
    /**
     * @return array{asset: MediaAsset, image: ?ProductImage, url: string}
     */
    public function handle(UploadedFile $file, ?User $actor, ?Product $product = null, ?string $alt = null): array
    {
        $disk = self::disk();
        $ext = strtolower($file->getClientOriginalExtension() ?: $file->extension() ?: 'jpg');
        $key = 'workspaces/'.CurrentWorkspace::id().'/products/'.Str::uuid7().'.'.$ext;
        Storage::disk($disk)->putFileAs(dirname($key), $file, basename($key), ['visibility' => 'public']);
        [$w, $h] = @getimagesize($file->getRealPath()) ?: [null, null];

        $asset = MediaAsset::query()->create([
            'kind' => MediaKind::Image,
            'purpose' => 'product_image',
            'disk' => $disk,
            'bucket' => (string) (config("filesystems.disks.$disk.bucket") ?? $disk),
            'storage_key' => $key,
            'file_name' => $file->getClientOriginalName(),
            'mime_type' => $file->getMimeType() ?? 'image/jpeg',
            'size_bytes' => $file->getSize() ?: 0,
            'width' => $w,
            'height' => $h,
            'checksum_sha256' => hash_file('sha256', $file->getRealPath()) ?: null,
            'status' => MediaStatus::Ready,
            'created_by' => $actor?->id,
        ]);
        $url = self::urlFor($asset);

        $image = $product ? ProductImage::query()->create([
            'product_id' => $product->id,
            'media_asset_id' => $asset->id,
            'url' => $url,
            'alt' => $alt,
            'position' => (int) $product->images()->max('position') + 1,
        ]) : null;

        return ['asset' => $asset, 'image' => $image, 'url' => $url];
    }

    /** S3 when a bucket is configured (MinIO locally, R2 in production), else the public disk. */
    public static function disk(): string
    {
        return config('filesystems.disks.s3.bucket') ? 's3' : 'public';
    }

    public static function urlFor(MediaAsset $asset): string
    {
        return Storage::disk($asset->disk)->url($asset->storage_key);
    }
}
