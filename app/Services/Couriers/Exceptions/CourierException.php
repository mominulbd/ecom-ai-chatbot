<?php

declare(strict_types=1);

namespace App\Services\Couriers\Exceptions;

use RuntimeException;

/** A courier API call failed. The message is user-safe (never contains credentials). */
class CourierException extends RuntimeException
{
    public function __construct(string $message, public readonly string $errorCode = 'COURIER_ERROR', public readonly ?int $httpStatus = null)
    {
        parent::__construct($message);
    }
}
