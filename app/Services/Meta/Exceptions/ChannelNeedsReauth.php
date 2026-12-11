<?php

declare(strict_types=1);

namespace App\Services\Meta\Exceptions;

/**
 * The channel token is invalid/expired or lacks a permission: the channel must be reconnected (status needs_reauth).
 */
class ChannelNeedsReauth extends MetaApiException {}
