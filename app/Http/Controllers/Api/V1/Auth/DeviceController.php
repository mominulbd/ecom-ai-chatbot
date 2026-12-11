<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Auth;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\StoreDeviceRequest;
use App\Http\Resources\Core\DeviceResource;
use App\Models\Device;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/**
 * Push notification devices (FCM / APNs tokens).
 *
 * @tags Devices
 */
class DeviceController extends Controller
{
    /**
     * Register a device.
     *
     * Idempotent per push token: re-registering the same token updates it (and moves it to the current
     * user if another account used it before).
     */
    public function store(StoreDeviceRequest $request): DeviceResource
    {
        $data = $request->validated();

        $device = Device::query()->firstOrNew(['push_token_hash' => hash('sha256', $data['push_token'])]);
        $device->fill([
            'user_id' => $request->user()->getKey(),
            'platform' => $data['platform'],
            'push_token' => $data['push_token'],
            'name' => $data['name'] ?? $device->name,
            'app_version' => $data['app_version'] ?? $device->app_version,
            'locale' => $data['locale'] ?? $device->locale,
            'last_seen_at' => now(),
        ])->save();

        return DeviceResource::make($device);
    }

    /**
     * Unregister a device (e.g. on logout).
     */
    public function destroy(Request $request, string $device): Response
    {
        $request->user()->devices()->whereKey($device)->firstOrFail()->delete();

        return response()->noContent();
    }
}
