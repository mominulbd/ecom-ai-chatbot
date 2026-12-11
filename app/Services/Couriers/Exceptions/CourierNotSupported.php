<?php

declare(strict_types=1);

namespace App\Services\Couriers\Exceptions;

/** The courier has no (public) API for this operation. */
class CourierNotSupported extends CourierException
{
    public function __construct(string $courier, string $operation)
    {
        parent::__construct("{$courier}: {$operation} is not supported by the courier API", 'COURIER_NOT_SUPPORTED', 501);
    }
}
