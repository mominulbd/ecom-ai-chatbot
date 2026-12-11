<?php

declare(strict_types=1);

namespace App\Services\Channels;

use App\Exceptions\DomainException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Str;

/**
 * Short-lived, one-time server-side state for Meta connect flows (legacy connect-state.ts):
 *  - OAuth `state` (10 min) bound to the workspace + user that started the flow (CSRF for the redirect).
 *  - Facebook connect session (30 min): the long-lived user token and Page tokens between "pick pages" steps,
 *    encrypted at rest in the cache, never sent to the browser.
 */
class ConnectStateStore
{
    public const int STATE_TTL = 600;

    public const int SESSION_TTL = 1800;

    /**
     * @param  array<string, mixed>  $extra
     */
    public function issueState(string $flow, string $workspaceId, string $userId, array $extra = []): string
    {
        $state = Str::random(40);
        Cache::put('channels:oauth:'.$state, Crypt::encrypt(['flow' => $flow, 'workspace_id' => $workspaceId, 'user_id' => $userId, ...$extra]), self::STATE_TTL);

        return $state;
    }

    /**
     * One-time consume; throws CONNECT_STATE_INVALID when unknown, expired, reused or bound to someone else.
     *
     * @return array<string, mixed>
     */
    public function consumeState(string $flow, ?string $state, string $workspaceId, string $userId): array
    {
        $raw = $state ? Cache::pull('channels:oauth:'.$state) : null;
        $data = is_string($raw) ? Crypt::decrypt($raw) : null;
        if (! is_array($data) || $data['flow'] !== $flow || $data['workspace_id'] !== $workspaceId || $data['user_id'] !== $userId) {
            throw DomainException::make('CONNECT_STATE_INVALID', __('channels.errors.state_invalid'), 422);
        }

        return $data;
    }

    /**
     * @param  array<string, mixed>  $data
     */
    public function putSession(string $workspaceId, string $userId, array $data): string
    {
        $id = Str::random(32);
        Cache::put($this->sessionKey($id), Crypt::encrypt(['workspace_id' => $workspaceId, 'user_id' => $userId, 'data' => $data]), self::SESSION_TTL);

        return $id;
    }

    /**
     * @return array<string, mixed>
     */
    public function getSession(?string $id, string $workspaceId, string $userId): array
    {
        $raw = $id ? Cache::get($this->sessionKey($id)) : null;
        $s = is_string($raw) ? Crypt::decrypt($raw) : null;
        if (! is_array($s) || $s['workspace_id'] !== $workspaceId || $s['user_id'] !== $userId) {
            throw DomainException::make('CONNECT_SESSION_EXPIRED', __('channels.errors.session_expired'), 422);
        }

        return $s['data'];
    }

    public function forgetSession(string $id): void
    {
        Cache::forget($this->sessionKey($id));
    }

    private function sessionKey(string $id): string
    {
        return 'channels:connect:'.$id;
    }
}
