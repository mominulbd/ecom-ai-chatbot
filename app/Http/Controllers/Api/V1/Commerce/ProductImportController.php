<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Commerce;

use App\Actions\Commerce\ImportProducts;
use App\Http\Controllers\Controller;
use App\Http\Requests\Commerce\ImportProductsRequest;
use App\Http\Resources\Commerce\ProductImportResource;
use App\Models\ProductImport;
use App\Services\Commerce\ProductCsv;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;
use Symfony\Component\HttpFoundation\Response;

/**
 * CSV product import: template, validation preview, import (queued for large files).
 *
 * @tags Commerce · Import
 */
class ProductImportController extends Controller
{
    /**
     * Download the CSV template (UTF-8 with BOM, Bangla examples).
     */
    public function template(): Response
    {
        Gate::authorize('manage-workspace');

        return response(ProductCsv::template(), 200, ['Content-Type' => 'text/csv; charset=UTF-8', 'Content-Disposition' => 'attachment; filename="products-template.csv"']);
    }

    /**
     * Preview an import.
     *
     * Parses and validates the CSV without writing: rows with `valid`, `action` (create|update), `errors`, `warnings`,
     * plus a summary. Accepts Bangla headers, Bangla digits and ৳/টাকা in prices.
     */
    public function preview(ImportProductsRequest $request): JsonResponse
    {
        return response()->json(ProductCsv::parse((string) file_get_contents($request->file('file')->getRealPath())));
    }

    /**
     * Import products.
     *
     * Valid rows are upserted by SKU; invalid rows are skipped. Files over 200 rows are processed on the queue:
     * poll the returned import until `status` is completed or failed.
     */
    public function store(ImportProductsRequest $request, ImportProducts $import): JsonResponse
    {
        return ProductImportResource::make($import->start($request->file('file'), $request->user()))->response()->setStatusCode(201);
    }

    /**
     * Import status.
     */
    public function show(ProductImport $import): ProductImportResource
    {
        return ProductImportResource::make($import);
    }
}
