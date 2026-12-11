<?php

declare(strict_types=1);

namespace App\Services\Meta\Exceptions;

use RuntimeException;
use Throwable;

/**
 * Every failed Meta call. Subclasses: ChannelNeedsReauth (token/permission problems) and MetaRateLimited.
 * Never carries a token in its message.
 */
class MetaApiException extends RuntimeException
{
    /** Graph platform / BUC throttling codes. */
    private const array RATE_LIMIT_CODES = [4, 17, 32, 613, 80001, 80002, 80003, 80004, 80005, 80006, 80008, 80009, 80014];

    /** WhatsApp throughput, pair rate, spam rate, account rate. */
    private const array WA_RATE_LIMIT_CODES = [130429, 131048, 131056, 133016, 130472];

    private const array TOKEN_CODES = [190, 102, 2500];

    private const array TOKEN_SUBCODES = [458, 459, 460, 463, 464, 467, 492];

    private const array PERMISSION_CODES = [3, 10, 200, 230, 283, 299, 131005];

    private const array WINDOW_SUBCODES = [2018278, 2534022, 2018109];

    private const array THREAD_OWNED_SUBCODES = [2018300, 2534037];

    private const array RECIPIENT_SUBCODES = [2018001, 2018108, 2534014, 2018218, 1545041];

    private const array WA_RECIPIENT_CODES = [131026, 131030, 131021, 131050];

    private const array TEMPORARY_CODES = [1, 2, 131000, 131016, 133004, 135000];

    final public function __construct(
        public readonly MetaErrorKind $kind,
        string $message,
        public readonly ?int $httpStatus = null,
        public readonly ?int $metaCode = null,
        public readonly ?int $metaSubcode = null,
        public readonly ?string $fbtraceId = null,
        public readonly ?int $retryAfterSeconds = null,
        ?Throwable $previous = null,
    ) {
        parent::__construct($message, 0, $previous);
    }

    /**
     * Builds the right subclass for a kind.
     */
    public static function of(
        MetaErrorKind $kind,
        string $message,
        ?int $httpStatus = null,
        ?int $code = null,
        ?int $subcode = null,
        ?string $fbtraceId = null,
        ?int $retryAfterSeconds = null,
        ?Throwable $previous = null,
    ): self {
        $class = match ($kind) {
            MetaErrorKind::TokenInvalid, MetaErrorKind::Permission => ChannelNeedsReauth::class,
            MetaErrorKind::RateLimited => MetaRateLimited::class,
            default => self::class,
        };

        return new $class($kind, $message, $httpStatus, $code, $subcode, $fbtraceId, $retryAfterSeconds, $previous);
    }

    /**
     * @param  array<string, mixed>|null  $body  The Graph error object (`error` key of the response)
     */
    public static function fromResponse(int $httpStatus, ?array $body, ?int $retryAfterSeconds = null): self
    {
        $code = isset($body['code']) && is_numeric($body['code']) ? (int) $body['code'] : null;
        $sub = isset($body['error_subcode']) && is_numeric($body['error_subcode']) ? (int) $body['error_subcode'] : null;
        $kind = self::classify($httpStatus, $code, $sub, (bool) ($body['is_transient'] ?? false));
        $message = (string) ($body['error_user_msg'] ?? $body['message'] ?? "Meta API request failed with HTTP {$httpStatus}");

        return self::of(
            $kind,
            mb_substr($message, 0, 500),
            $httpStatus,
            $code,
            $sub,
            isset($body['fbtrace_id']) ? (string) $body['fbtrace_id'] : null,
            $kind === MetaErrorKind::RateLimited ? ($retryAfterSeconds ?? 60) : null,
        );
    }

    public static function classify(?int $httpStatus, ?int $code, ?int $sub, bool $transient = false): MetaErrorKind
    {
        return match (true) {
            $code !== null && in_array($code, self::TOKEN_CODES, true) => MetaErrorKind::TokenInvalid,
            $sub !== null && in_array($sub, self::TOKEN_SUBCODES, true) => MetaErrorKind::TokenInvalid,
            $sub !== null && in_array($sub, self::THREAD_OWNED_SUBCODES, true) => MetaErrorKind::ThreadOwned,
            $sub !== null && in_array($sub, self::WINDOW_SUBCODES, true), $code === 131047 => MetaErrorKind::WindowClosed,
            $code !== null && (in_array($code, self::RATE_LIMIT_CODES, true) || in_array($code, self::WA_RATE_LIMIT_CODES, true)) => MetaErrorKind::RateLimited,
            $sub !== null && in_array($sub, self::RECIPIENT_SUBCODES, true), $code === 551 => MetaErrorKind::Recipient,
            $code !== null && in_array($code, self::WA_RECIPIENT_CODES, true) => MetaErrorKind::Recipient,
            $code !== null && in_array($code, self::PERMISSION_CODES, true) => MetaErrorKind::Permission,
            $code !== null && $code >= 200 && $code < 300 => MetaErrorKind::Permission,
            $transient, $code !== null && in_array($code, self::TEMPORARY_CODES, true) => MetaErrorKind::Temporary,
            $httpStatus === 429 => MetaErrorKind::RateLimited,
            $httpStatus !== null && $httpStatus >= 500 => MetaErrorKind::Temporary,
            $httpStatus === 401 => MetaErrorKind::TokenInvalid,
            $httpStatus === 403 => MetaErrorKind::Permission,
            $code === 100, $httpStatus !== null && $httpStatus >= 400 => MetaErrorKind::InvalidRequest,
            default => MetaErrorKind::Unknown,
        };
    }

    /** Retrying the same call later can succeed. */
    public function retryable(): bool
    {
        return $this->kind === MetaErrorKind::Temporary || $this->kind === MetaErrorKind::RateLimited;
    }

    /** The outcome of a send is unknown (do not retry blindly; reconcile via echoes/statuses). */
    public function ambiguous(): bool
    {
        return $this->kind === MetaErrorKind::Timeout;
    }

    /** Short machine code stored in messages.error_code, e.g. "meta:10/2018278". */
    public function shortCode(): string
    {
        if ($this->metaCode === null) {
            return 'meta:'.$this->kind->value;
        }

        return $this->metaSubcode !== null ? "meta:{$this->metaCode}/{$this->metaSubcode}" : "meta:{$this->metaCode}";
    }

    /** Our API error code for this failure. */
    public function errorCode(): string
    {
        return match ($this->kind) {
            MetaErrorKind::TokenInvalid, MetaErrorKind::Permission => 'CHANNEL_NEEDS_REAUTH',
            MetaErrorKind::WindowClosed => 'CHANNEL_WINDOW_CLOSED',
            MetaErrorKind::RateLimited => 'RATE_LIMITED',
            default => 'CHANNEL_API_ERROR',
        };
    }
}
