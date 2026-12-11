<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\ProductImportStatus;
use App\Models\Concerns\BelongsToWorkspace;

/**
 * A CSV product import run (large files are processed on the queue).
 */
class ProductImport extends BaseModel
{
    use BelongsToWorkspace;

    /** @var array<string, mixed> */
    protected $attributes = ['errors' => '[]'];

    protected function casts(): array
    {
        return [
            'status' => ProductImportStatus::class,
            'errors' => 'array',
            'total_rows' => 'integer',
            'created_count' => 'integer',
            'updated_count' => 'integer',
            'skipped_count' => 'integer',
            'finished_at' => 'datetime',
        ];
    }
}
