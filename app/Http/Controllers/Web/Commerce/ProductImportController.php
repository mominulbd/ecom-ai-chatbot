<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Commerce;

use App\Actions\Commerce\ImportProducts;
use App\Http\Controllers\Controller;
use App\Http\Requests\Commerce\ImportProductsRequest;
use App\Http\Resources\Commerce\ProductImportResource;
use App\Models\ProductImport;
use App\Services\Commerce\ProductCsv;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\Response as HttpResponse;

class ProductImportController extends Controller
{
    public function create(): Response
    {
        Gate::authorize('manage-workspace');

        return Inertia::render('commerce/products/import', [
            'recent' => ProductImportResource::collection(ProductImport::query()->latest()->limit(5)->get()),
            'columns' => ProductCsv::COLUMNS,
        ]);
    }

    public function template(): HttpResponse
    {
        return response(ProductCsv::template(), 200, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="products-template.csv"',
        ]);
    }

    /** Parse + validate without writing (step 3 "preview"). */
    public function preview(ImportProductsRequest $request): JsonResponse
    {
        return response()->json(ProductCsv::parse((string) file_get_contents($request->file('file')->getRealPath())));
    }

    public function store(ImportProductsRequest $request, ImportProducts $import): JsonResponse
    {
        return ProductImportResource::make($import->start($request->file('file'), $request->user()))->response()->setStatusCode(201);
    }

    public function show(ProductImport $import): ProductImportResource
    {
        return ProductImportResource::make($import);
    }
}
