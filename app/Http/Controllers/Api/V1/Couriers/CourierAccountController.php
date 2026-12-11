<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Couriers;

use App\Actions\Couriers\ConnectCourier;
use App\Actions\Couriers\CourierOverview;
use App\Actions\Couriers\DisconnectCourier;
use App\Actions\Couriers\TestCourierConnection;
use App\Actions\Couriers\UpdateCourierAccount;
use App\Http\Controllers\Controller;
use App\Http\Requests\Couriers\ConnectCourierRequest;
use App\Http\Requests\Couriers\TestCourierRequest;
use App\Http\Requests\Couriers\UpdateCourierAccountRequest;
use App\Http\Resources\Couriers\CourierAccountResource;
use App\Models\CourierAccount;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Gate;
use Symfony\Component\HttpFoundation\Response;

/**
 * Courier connections (Steadfast, Pathao, RedX, CarryBee, Paperfly, own rider) and the BDCourier
 * fraud-check key. Credentials are write-only: responses carry a masked `key_hint`, never secrets.
 *
 * @tags Couriers
 */
class CourierAccountController extends Controller
{
    /**
     * List connected couriers.
     *
     * Includes per-courier stats (success rate, average days, parcels this month, COD pending) and the last
     * connection test. Cursor-paginated.
     */
    public function index(Request $request, CourierOverview $overview): AnonymousResourceCollection
    {
        Gate::authorize('access-workspace');
        $stats = $overview->perCourier();
        $page = CourierAccount::query()->orderByDesc('is_default')->orderBy('id')->cursorPaginate(min((int) $request->query('per_page', 30), 100));
        $page->setCollection($page->getCollection()->map(fn (CourierAccount $a) => (new CourierAccountResource($a))->withStats($stats[$a->courier->value] ?? null)));

        return CourierAccountResource::collection($page);
    }

    /**
     * Connect a courier.
     *
     * Credentials by courier — steadfast: `api_key`, `secret_key`; pathao: `client_id`, `client_secret`,
     * `username`, `password` (+ `store_id`); redx: `access_token`; carrybee: `client_id`, `client_secret`,
     * `client_context` (+ `store_id`); bdcourier: `api_key`. The connection is tested before saving
     * (422 COURIER_TEST_FAILED otherwise). Reconnecting an existing courier replaces only the sent fields.
     * `meta.webhook_secret` (shown once) goes into the courier's webhook URL as `?token=`.
     */
    public function store(ConnectCourierRequest $request, ConnectCourier $connect): JsonResponse
    {
        $result = $connect->handle(CurrentWorkspace::get(), $request->user(), $request->courier(), $request->validated());

        return CourierAccountResource::make($result['account'])
            ->additional(['meta' => ['webhook_secret' => $result['webhook_secret']]])
            ->response()->setStatusCode(Response::HTTP_CREATED);
    }

    /** Show a courier connection. */
    public function show(CourierAccount $account): CourierAccountResource
    {
        Gate::authorize('access-workspace');

        return CourierAccountResource::make($account);
    }

    /** Update courier settings (store, zones, default / backup, COD sync). */
    public function update(UpdateCourierAccountRequest $request, CourierAccount $account, UpdateCourierAccount $update): CourierAccountResource
    {
        return CourierAccountResource::make($update->handle($account, $request->validated()));
    }

    /**
     * Test the connection.
     *
     * Always 200: read `last_test.ok` / `last_test.error`. A 401 from the courier marks the account `needs_reauth`.
     */
    public function test(TestCourierRequest $request, CourierAccount $account, TestCourierConnection $test): CourierAccountResource
    {
        return CourierAccountResource::make($test->handle($account));
    }

    /** Disconnect a courier (routing rules that used it are switched off). */
    public function destroy(CourierAccount $account, DisconnectCourier $disconnect): Response
    {
        Gate::authorize('manage-workspace');
        $disconnect->handle($account);

        return response()->noContent();
    }
}
