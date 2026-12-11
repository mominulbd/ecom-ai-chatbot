<?php

declare(strict_types=1);

namespace App\Services\Meta\Exceptions;

/**
 * Meta throttled the call. `retryAfterSeconds` says when to try again.
 */
class MetaRateLimited extends MetaApiException {}
