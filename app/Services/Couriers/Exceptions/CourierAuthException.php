<?php

declare(strict_types=1);

namespace App\Services\Couriers\Exceptions;

/** 401/403 or an expired token: the account needs to be reconnected. */
class CourierAuthException extends CourierException
{
    public function __construct(string $message = 'Unauthorized', ?int $httpStatus = 401)
    {
        parent::__construct($message, 'COURIER_AUTH_FAILED', $httpStatus);
    }
}
