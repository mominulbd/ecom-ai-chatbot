<?php

declare(strict_types=1);

namespace App\Services\Meta\Exceptions;

/**
 * Coarse classification of a Meta Graph / Instagram / WhatsApp Cloud API failure (legacy errors.ts).
 */
enum MetaErrorKind: string
{
    /** Invalid/expired token: mark the channel needs_reauth, never retry. */
    case TokenInvalid = 'token_invalid';
    /** Outside the 24 h (or 7-day private reply) window. */
    case WindowClosed = 'window_closed';
    /** Throttled: back off (retryAfterSeconds) and pause this destination. */
    case RateLimited = 'rate_limited';
    /** Missing permission / task on the asset (reconnect with the right scopes). */
    case Permission = 'permission';
    /** Another app (e.g. Meta Business Agent) owns the thread. */
    case ThreadOwned = 'thread_owned';
    /** The user can't be reached (blocked, deleted, not on WhatsApp). */
    case Recipient = 'recipient';
    case InvalidRequest = 'invalid_request';
    /** Transient Meta error / 5xx: safe to retry. */
    case Temporary = 'temporary';
    /** No response: the outcome of a send is unknown (never retried blindly). */
    case Timeout = 'timeout';
    case Unsupported = 'unsupported';
    case Unknown = 'unknown';
}
