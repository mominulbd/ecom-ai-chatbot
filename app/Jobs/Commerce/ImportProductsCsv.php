<?php

declare(strict_types=1);

namespace App\Jobs\Commerce;

use App\Actions\Commerce\ImportProducts;
use App\Jobs\Concerns\InteractsWithWorkspace;
use App\Models\ProductImport;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

/** Large CSV product imports (queue "default"). Idempotent per import id: completed imports are skipped. */
class ImportProductsCsv implements ShouldQueue
{
    use InteractsWithWorkspace, Queueable;

    public int $tries = 2;

    public int $timeout = 600;

    /** @var list<int> */
    public array $backoff = [30, 120];

    public function __construct(public string $importId) {}

    public function handle(ImportProducts $import): void
    {
        $row = ProductImport::query()->find($this->importId);
        if ($row && $row->status->value !== 'completed') {
            $import->run($row);
        }
    }
}
