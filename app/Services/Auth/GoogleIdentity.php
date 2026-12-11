<?php

declare(strict_types=1);

namespace App\Services\Auth;

/**
 * A verified Google account (from Socialite or a verified ID token).
 */
final readonly class GoogleIdentity
{
    public function __construct(
        public string $sub,
        public string $email,
        public string $name,
        public ?string $avatarUrl = null,
    ) {}
}
