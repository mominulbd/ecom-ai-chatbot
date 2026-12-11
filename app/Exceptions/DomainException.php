<?php

declare(strict_types=1);

namespace App\Exceptions;

use RuntimeException;
use Throwable;

/**
 * A business-rule failure with a stable machine code.
 *
 * Rendered as `{message, code, errors?}` for the API and as a flash toast (redirect back) for Inertia.
 *
 *     throw DomainException::make('ORDER_ALREADY_SHIPPED', __('commerce.order_already_shipped'), 409);
 */
class DomainException extends RuntimeException
{
    /**
     * @param  array<string, list<string>>  $errors
     */
    final public function __construct(
        public readonly string $errorCode,
        string $message,
        public readonly int $status = 422,
        public readonly array $errors = [],
        ?Throwable $previous = null,
    ) {
        parent::__construct($message, 0, $previous);
    }

    /**
     * @param  array<string, list<string>>  $errors
     */
    public static function make(string $code, string $message, int $status = 422, array $errors = []): static
    {
        return new static($code, $message, $status, $errors);
    }

    /**
     * @return array{message: string, code: string, errors?: array<string, list<string>>}
     */
    public function toArray(): array
    {
        $payload = ['message' => $this->getMessage(), 'code' => $this->errorCode];

        if ($this->errors !== []) {
            $payload['errors'] = $this->errors;
        }

        return $payload;
    }
}
