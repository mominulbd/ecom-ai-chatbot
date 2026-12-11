<?php

declare(strict_types=1);

namespace App\Actions\Commerce;

use App\Enums\ProductImportStatus;
use App\Enums\ProductStatus;
use App\Enums\StockMovementReason;
use App\Jobs\Ai\EmbedProduct;
use App\Jobs\Commerce\ImportProductsCsv;
use App\Models\Product;
use App\Models\ProductCategory;
use App\Models\ProductImage;
use App\Models\ProductImport;
use App\Models\ProductVariant;
use App\Models\User;
use App\Services\Commerce\ProductCsv;
use App\Services\Commerce\ProductRules;
use App\Services\Commerce\StockLedger;
use App\Support\Audit;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Throwable;

/**
 * CSV import: valid rows are applied (upsert by SKU; rows with the same name become one product's variants),
 * invalid rows are skipped. Files above ProductCsv::QUEUE_THRESHOLD rows are processed on the queue.
 */
final class ImportProducts
{
    public function start(UploadedFile $file, ?User $actor): ProductImport
    {
        $text = (string) file_get_contents($file->getRealPath());
        $key = 'imports/'.Str::uuid7().'.csv';
        Storage::disk('local')->put($key, $text);
        $import = ProductImport::query()->create([
            'status' => ProductImportStatus::Pending,
            'file_name' => $file->getClientOriginalName(),
            'disk' => 'local',
            'storage_key' => $key,
            'created_by' => $actor?->id,
        ]);
        $lines = substr_count($text, "\n");
        if ($lines > ProductCsv::QUEUE_THRESHOLD) {
            dispatch((new ImportProductsCsv($import->id))->forWorkspace($import->workspace_id));

            return $import;
        }

        return $this->run($import, $actor);
    }

    public function run(ProductImport $import, ?User $actor = null): ProductImport
    {
        $import->update(['status' => ProductImportStatus::Processing]);
        try {
            $parsed = ProductCsv::parse((string) Storage::disk($import->disk)->get((string) $import->storage_key));
            [$created, $updated] = $this->apply($parsed['rows'], $actor);
            $import->update([
                'status' => ProductImportStatus::Completed,
                'total_rows' => $parsed['total_rows'],
                'created_count' => $created,
                'updated_count' => $updated,
                'skipped_count' => $parsed['summary']['invalid'],
                'errors' => array_slice($parsed['errors'], 0, 500),
                'finished_at' => now(),
            ]);
            Audit::record('products.imported', $import, ['created' => $created, 'updated' => $updated, 'skipped' => $parsed['summary']['invalid']]);
        } catch (Throwable $e) {
            $import->update(['status' => ProductImportStatus::Failed, 'errors' => [['row' => 0, 'column' => null, 'code' => 'import_failed', 'message' => $e->getMessage(), 'severity' => 'error']], 'finished_at' => now()]);
            report($e);
        }

        return $import->refresh();
    }

    /**
     * @param  list<array<string, mixed>>  $rows
     * @return array{0: int, 1: int} [products created, variants updated]
     */
    public function apply(array $rows, ?User $actor): array
    {
        $created = 0;
        $updated = 0;
        $ledger = StockLedger::as($actor);
        $groups = [];
        foreach ($rows as $r) {
            if ($r['valid']) {
                $groups[mb_strtolower($r['name'])][] = $r;
            }
        }
        foreach ($groups as $groupRows) {
            DB::transaction(function () use ($groupRows, $ledger, &$created, &$updated): void {
                $first = $groupRows[0];
                $product = null;
                foreach ($groupRows as $r) {
                    if ($r['sku'] && ($v = ProductVariant::query()->with('product')->where('sku', $r['sku'])->first())) {
                        $product = $v->product;
                        break;
                    }
                }
                $product ??= Product::query()->where('name', $first['name'])->first();
                $isNew = $product === null;
                $category = $first['category'] ? ProductCategory::query()->firstOrCreate(['name' => $first['category']]) : null;
                $product ??= new Product(['status' => ProductStatus::Active, 'option_names' => $first['option_names']]);
                $product->fill(array_filter([
                    'name' => $first['name'], 'name_en' => $first['name_en'], 'description' => $first['description'],
                    'category_id' => $category?->id, 'category' => $category?->name,
                    'status' => $first['status'] ? ProductStatus::from($first['status']) : null,
                ], fn ($v) => $v !== null));
                if ($isNew) {
                    $product->option_names = $first['option_names'];
                }
                $product->save();
                $created += $isNew ? 1 : 0;

                $position = (int) $product->variants()->max('position');
                foreach ($groupRows as $r) {
                    $variant = $r['sku'] ? ProductVariant::query()->where('sku', $r['sku'])->first() : null;
                    if ($variant === null && $r['options'] === [] && ! $isNew) {
                        $variant = $product->variants()->orderBy('position')->first();
                    }
                    $attrs = array_filter([
                        'price_minor' => $r['price_minor'],
                        'compare_at_price_minor' => $r['compare_at_price_minor'],
                        'sku' => $r['sku'],
                    ], fn ($v) => $v !== null);
                    if ($variant) {
                        $variant->update($attrs);
                        if ($r['stock'] !== null && $r['stock'] !== $variant->stock_qty) {
                            $ledger->adjust($variant, (int) $r['stock'], 'set', StockMovementReason::Import);
                        }
                        $updated++;
                    } else {
                        $variant = $product->variants()->create($attrs + [
                            'title' => ProductRules::variantTitle($product->option_names, $r['options']),
                            'options' => $r['options'],
                            'stock_qty' => (int) ($r['stock'] ?? 0),
                            'is_default' => $isNew && $position === 0 && $product->variants()->count() === 0,
                            'position' => $isNew && $product->variants()->count() === 0 ? 0 : ++$position,
                        ]);
                        $ledger->initial($variant, $variant->stock_qty, StockMovementReason::Import);
                    }
                    if ($r['image_url'] && ! $product->images()->where('url', $r['image_url'])->exists()) {
                        ProductImage::query()->create(['product_id' => $product->id, 'variant_id' => $r['options'] ? $variant->id : null, 'url' => $r['image_url'], 'position' => (int) $product->images()->max('position') + 1]);
                    }
                }
                if (class_exists(EmbedProduct::class)) {
                    dispatch(new EmbedProduct($product->id));
                }
            });
        }

        return [$created, $updated];
    }
}
