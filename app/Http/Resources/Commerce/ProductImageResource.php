<?php

declare(strict_types=1);

namespace App\Http\Resources\Commerce;

use App\Models\ProductImage;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin ProductImage
 */
class ProductImageResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'url' => $this->url,
            'alt' => $this->alt,
            'variant_id' => $this->variant_id,
            'media_asset_id' => $this->media_asset_id,
            'position' => (int) $this->position,
        ];
    }
}
