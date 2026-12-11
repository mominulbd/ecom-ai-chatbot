<?php

declare(strict_types=1);

namespace App\Http\Resources\Commerce;

use App\Models\ProductImport;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin ProductImport
 */
class ProductImportResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'status' => $this->status->value,
            'file_name' => $this->file_name,
            'total_rows' => (int) $this->total_rows,
            'created_count' => (int) $this->created_count,
            'updated_count' => (int) $this->updated_count,
            'skipped_count' => (int) $this->skipped_count,
            'errors' => $this->errors ?? [],
            'finished_at' => $this->finished_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
