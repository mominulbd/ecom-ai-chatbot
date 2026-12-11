<?php

declare(strict_types=1);

use App\Enums\Couriers\CourierAccountStatus;
use App\Enums\OrderStatus;
use App\Models\CourierAccount;
use App\Models\Order;
use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;

/**
 * A connected courier account in $ws with fake credentials.
 *
 * @param  array<string, mixed>  $attrs
 */
function courierAccount(Workspace $ws, string $courier = 'steadfast', array $attrs = []): CourierAccount
{
    $creds = [
        'steadfast' => ['api_key' => 'sf-key', 'secret_key' => 'sf-secret'],
        'pathao' => ['client_id' => 'pid', 'client_secret' => 'psecret', 'username' => 'm@x.test', 'password' => 'pw'],
        'redx' => ['access_token' => 'redx-token'],
        'carrybee' => ['client_id' => 'cbid', 'client_secret' => 'cbsecret', 'client_context' => 'ctx'],
        'bdcourier' => ['api_key' => 'bdc-key'],
        'own_rider' => [],
    ][$courier];

    return CurrentWorkspace::runAs($ws, function () use ($courier, $creds, $attrs) {
        $a = new CourierAccount(['courier' => $courier, 'status' => CourierAccountStatus::Connected, 'credentials' => $creds] + $attrs);
        $secret = $a->rotateWebhookSecret();
        $a->credentials = $creds + ['webhook_secret' => $secret];
        $a->save();

        return $a;
    });
}

/**
 * @param  array<string, mixed>  $attrs
 */
function courierOrder(Workspace $ws, array $attrs = []): Order
{
    return CurrentWorkspace::runAs($ws, fn () => Order::factory()->create($attrs + ['status' => OrderStatus::Confirmed, 'customer_phone' => '+8801712345678', 'district' => 'Dhaka', 'area' => 'Mirpur']));
}

/** BDCourier /courier-check response. */
function bdcourierResponse(int $total, int $delivered): array
{
    return ['status' => 'success', 'data' => [
        'steadfast' => ['name' => 'Steadfast', 'total_parcel' => $total, 'success_parcel' => $delivered, 'cancelled_parcel' => $total - $delivered],
        'pathao' => ['name' => 'Pathao', 'total_parcel' => 0, 'success_parcel' => 0, 'cancelled_parcel' => 0],
        'summary' => ['total_parcel' => $total, 'success_parcel' => $delivered, 'cancelled_parcel' => $total - $delivered],
    ], 'reports' => []];
}
