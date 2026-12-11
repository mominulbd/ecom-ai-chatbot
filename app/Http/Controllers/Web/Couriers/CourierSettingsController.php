<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Couriers;

use App\Http\Controllers\Api\V1\Couriers\CourierSettingsController as ApiController;

/**
 * Web (session) endpoints: same requests, actions and JSON resources as the mobile API
 * (the settings page and courier panels call them with fetch and reload their props).
 */
class CourierSettingsController extends ApiController {}
