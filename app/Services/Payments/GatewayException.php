<?php

declare(strict_types=1);

namespace App\Services\Payments;

use RuntimeException;

/** A payment gateway call failed or returned an unusable response. Messages never contain credentials. */
final class GatewayException extends RuntimeException {}
