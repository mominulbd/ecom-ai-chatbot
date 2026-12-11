<?php

declare(strict_types=1);

namespace App\Services\Auth;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;

/**
 * Verifies a Google ID token (mobile Google Sign-In) with Google's tokeninfo endpoint.
 *
 * Accepted audiences: `services.google.client_id` plus `services.google.allowed_client_ids`
 * (the iOS / Android OAuth client ids). Returns null for any invalid, expired or unverified token.
 */
class GoogleIdTokenVerifier
{
    public const string TOKENINFO_URL = 'https://oauth2.googleapis.com/tokeninfo';

    public function verify(string $idToken): ?GoogleIdentity
    {
        $audiences = $this->audiences();
        if ($audiences === []) {
            return null;
        }

        try {
            $response = Http::timeout(5)->acceptJson()->get(self::TOKENINFO_URL, ['id_token' => $idToken]);
        } catch (ConnectionException) {
            return null;
        }

        if (! $response->successful()) {
            return null;
        }

        /** @var array<string, mixed> $claims */
        $claims = $response->json() ?? [];

        $valid = in_array($claims['aud'] ?? null, $audiences, true)
            && in_array($claims['iss'] ?? null, ['accounts.google.com', 'https://accounts.google.com'], true)
            && (int) ($claims['exp'] ?? 0) > time()
            && in_array($claims['email_verified'] ?? false, [true, 'true'], true)
            && filled($claims['sub'] ?? null)
            && filled($claims['email'] ?? null);

        if (! $valid) {
            return null;
        }

        return new GoogleIdentity(
            sub: (string) $claims['sub'],
            email: strtolower((string) $claims['email']),
            name: (string) ($claims['name'] ?? strstr((string) $claims['email'], '@', true)),
            avatarUrl: isset($claims['picture']) ? (string) $claims['picture'] : null,
        );
    }

    /**
     * @return list<string>
     */
    private function audiences(): array
    {
        $ids = [config('services.google.client_id'), ...(array) config('services.google.allowed_client_ids', [])];

        return array_values(array_filter(array_map(static fn (mixed $id): string => trim((string) $id), $ids)));
    }
}
