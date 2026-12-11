<?php

declare(strict_types=1);

namespace App\Actions\TikTok;

use App\Exceptions\DomainException;
use App\Models\User;
use App\Models\Workspace;
use App\Services\TikTok\TikTokClient;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

/**
 * Builds the TikTok account holder authorization URL with a one-time CSRF `state`. The state (not the browser
 * session) carries the workspace and user, so a connection started from the mobile app can finish in any browser.
 */
final class StartTikTokConnection
{
    public const int STATE_TTL = 900;

    public function __construct(private readonly TikTokClient $client) {}

    /**
     * @param  'web'|'mobile'  $source
     * @return array{url: string, state: string, expires_at: string}
     */
    public function handle(Workspace $workspace, User $actor, string $source = 'web'): array
    {
        if (! $this->client->configured()) {
            throw DomainException::make('TIKTOK_NOT_CONFIGURED', __('tiktok.errors.not_configured'), 503);
        }

        $state = Str::random(40);
        Cache::put(self::cacheKey($state), [
            'workspace_id' => $workspace->id,
            'user_id' => $actor->id,
            'source' => $source,
        ], self::STATE_TTL);

        return [
            'url' => $this->client->authorizeUrl($state),
            'state' => $state,
            'expires_at' => now()->addSeconds(self::STATE_TTL)->toIso8601String(),
        ];
    }

    public static function cacheKey(string $state): string
    {
        return 'tiktok:oauth:'.hash('sha256', $state);
    }
}
