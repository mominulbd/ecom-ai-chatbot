<?php

declare(strict_types=1);

namespace App\Actions\Channels;

use App\Actions\Inbox\Realtime;
use App\Enums\ChannelStatus;
use App\Enums\ChannelType;
use App\Events\Channels\ChannelStatusChanged;
use App\Exceptions\DomainException;
use App\Models\Channel;
use App\Models\User;
use App\Models\Workspace;
use App\Services\Billing\Entitlements;
use App\Services\Channels\ConnectStateStore;
use App\Services\Channels\WhatsAppSlots;
use App\Services\Meta\Exceptions\MetaApiException;
use App\Services\Meta\MetaOAuth;
use App\Support\Audit;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Meta connect flows (legacy channels/connect.service.ts). Every flow subscribes webhooks BEFORE storing
 * anything (proves token + permissions), refuses accounts live in another workspace, respects plan limits for
 * new connections, and stores tokens only through the `encrypted` cast.
 *
 *  Facebook Pages: start (FLB dialog URL) -> callback (code exchange, long-lived token, page list kept in an
 *                  encrypted server-side session) -> connectPages (subscribe + one messenger and, optionally, one
 *                  fb_comments channel per page)
 *  Instagram:      start (IG Login URL) -> callback (code -> 60-day token, professional accounts only)
 *  WhatsApp:       Embedded Signup (JS SDK popup gives code + WABA id + phone number id) -> exchange, subscribe
 *                  WABA, register the number (Cloud API only; never for Coexistence), Coexistence sync requests
 *
 * Unverified without real Meta app credentials (META_APP_ID / META_APP_SECRET / META_FLB_CONFIG_ID /
 * META_WA_ES_CONFIG_ID / INSTAGRAM_APP_*): the Graph calls are covered by Http::fake tests only.
 */
final class ConnectChannels
{
    public function __construct(
        private readonly MetaOAuth $oauth,
        private readonly ConnectStateStore $state,
        private readonly CheckChannelHealth $health,
    ) {}

    /* ------------------------------ Facebook Pages ------------------------------ */

    public function facebookStart(User $user, string $redirectUri): string
    {
        $this->requireFacebook();
        $state = $this->state->issueState('facebook', CurrentWorkspace::id() ?? '', (string) $user->id);

        return $this->oauth->facebookLoginUrl($redirectUri, $state, (string) config('services.meta.flb_config_id') ?: null);
    }

    /**
     * @return array{session: string, pages: list<array<string, mixed>>, missing_permissions: list<string>}
     */
    public function facebookCallback(User $user, string $code, ?string $state, string $redirectUri): array
    {
        $this->requireFacebook();
        $ws = (string) CurrentWorkspace::id();
        $this->state->consumeState('facebook', $state, $ws, (string) $user->id);

        $short = $this->meta(fn () => $this->oauth->exchangeFacebookCode($code, $redirectUri));
        try {
            $userToken = $this->oauth->longLivedUserToken($short['access_token']);
        } catch (MetaApiException) {
            $userToken = $short['access_token']; // system-user tokens are already long-lived
        }
        $me = $this->meta(fn () => $this->oauth->facebookMe($userToken));
        try {
            $granted = $this->oauth->grantedPermissions($userToken);
        } catch (MetaApiException) {
            $granted = [];
        }
        $pages = $this->meta(fn () => $this->oauth->listPages($userToken));

        $required = array_values(array_unique([...MetaOAuth::REQUIRED_SCOPES['messenger'], ...MetaOAuth::REQUIRED_SCOPES['fb_comments']]));
        $missing = $granted !== [] ? array_values(array_diff($required, $granted)) : [];
        $live = $this->liveRows([ChannelType::Messenger, ChannelType::FbComments], array_column($pages, 'id'));

        $session = $this->state->putSession($ws, (string) $user->id, ['meta_user_id' => $me['id'], 'granted' => $granted, 'pages' => $pages]);

        return [
            'session' => $session,
            'missing_permissions' => $missing,
            'pages' => array_map(static function (array $p) use ($live, $ws, $missing): array {
                $rows = array_values(array_filter($live, static fn ($r) => $r['external_id'] === $p['id']));
                $pageMissing = $missing;
                if (! $p['access_token']) {
                    $pageMissing[] = 'page_access_token';
                }
                if ($p['tasks'] !== [] && ! in_array('MESSAGING', $p['tasks'], true) && ! in_array('MANAGE', $p['tasks'], true)) {
                    $pageMissing[] = 'task:MESSAGING';
                }

                return [
                    'id' => $p['id'],
                    'name' => $p['name'],
                    'category' => $p['category'],
                    'picture_url' => $p['picture_url'],
                    'instagram' => $p['instagram'],
                    'already_connected' => in_array($ws, array_column($rows, 'workspace_id'), true),
                    'connected_elsewhere' => array_filter($rows, static fn ($r) => $r['workspace_id'] !== $ws) !== [],
                    'missing_permissions' => array_values(array_unique($pageMissing)),
                ];
            }, $pages),
        ];
    }

    /**
     * @param  list<string>  $pageIds
     * @return list<Channel>
     */
    public function facebookConnectPages(User $user, string $sessionId, array $pageIds, bool $enableComments): array
    {
        $this->requireFacebook();
        $ws = (string) CurrentWorkspace::id();
        $session = $this->state->getSession($sessionId, $ws, (string) $user->id);

        $selected = [];
        foreach (array_unique($pageIds) as $id) {
            $page = null;
            foreach ($session['pages'] as $candidate) {
                if (($candidate['id'] ?? null) == $id) {
                    $page = $candidate;
                    break;
                }
            }
            if ($page === null) {
                throw DomainException::make('PAGE_NOT_GRANTED', __('channels.errors.page_not_granted'), 422);
            }
            if (empty($page['access_token'])) {
                throw DomainException::make('PAGE_TOKEN_MISSING', __('channels.errors.page_token_missing', ['name' => $page['name']]), 422);
            }
            $selected[] = $page;
        }

        $ids = array_column($selected, 'id');
        $this->assertNotElsewhere([ChannelType::Messenger, ChannelType::FbComments], $ids);
        $types = $enableComments ? [ChannelType::Messenger, ChannelType::FbComments] : [ChannelType::Messenger];
        $this->assertPlanRoom(ChannelType::Messenger, array_values(array_filter($ids, fn ($id) => ! $this->liveHere(ChannelType::Messenger, $id))));

        $commentsLive = array_column(array_filter($this->liveRows([ChannelType::FbComments], $ids), static fn ($r) => $r['workspace_id'] === $ws), 'external_id');
        foreach ($selected as $page) {
            $fields = MetaOAuth::pageWebhookFields(true, $enableComments || in_array($page['id'], $commentsLive, true));
            $this->meta(fn () => $this->oauth->subscribePage($page['id'], $page['access_token'], $fields));
        }

        $inputs = [];
        foreach ($selected as $page) {
            foreach ($types as $type) {
                $inputs[] = [
                    'type' => $type,
                    'external_id' => $page['id'],
                    'external_parent_id' => null,
                    'name' => $page['name'],
                    'username' => null,
                    'picture_url' => $page['picture_url'],
                    'access_token' => $page['access_token'],
                    'token_expires_at' => null,
                    'scopes' => $session['granted'],
                    'settings' => ['meta_user_id' => $session['meta_user_id'], 'page_tasks' => $page['tasks'], 'page_category' => $page['category']],
                ];
            }
        }
        $channels = $this->persist($user, $inputs);
        $this->state->forgetSession($sessionId);

        return $this->finish($channels);
    }

    /* -------------------------------- Instagram -------------------------------- */

    public function instagramStart(User $user, string $redirectUri): string
    {
        if (! $this->oauth->instagramConfigured()) {
            throw DomainException::make('META_NOT_CONFIGURED', __('channels.errors.instagram_not_configured'), 503);
        }
        $state = $this->state->issueState('instagram', CurrentWorkspace::id() ?? '', (string) $user->id);

        return $this->oauth->instagramLoginUrl($redirectUri, $state);
    }

    public function instagramCallback(User $user, string $code, ?string $state, string $redirectUri, bool $enableComments = true): Channel
    {
        if (! $this->oauth->instagramConfigured()) {
            throw DomainException::make('META_NOT_CONFIGURED', __('channels.errors.instagram_not_configured'), 503);
        }
        $this->state->consumeState('instagram', $state, (string) CurrentWorkspace::id(), (string) $user->id);

        $short = $this->meta(fn () => $this->oauth->exchangeInstagramCode($code, $redirectUri));
        $long = $this->meta(fn () => $this->oauth->instagramLongLivedToken($short['access_token']));
        $account = $this->meta(fn () => $this->oauth->instagramMe($long['access_token']));

        if ($account['account_type'] !== null && ! in_array(strtoupper($account['account_type']), ['BUSINESS', 'MEDIA_CREATOR', 'CREATOR'], true)) {
            throw DomainException::make('INSTAGRAM_PERSONAL_ACCOUNT', __('channels.errors.instagram_personal'), 422);
        }
        $perms = $short['permissions'];
        $missing = $perms !== [] ? array_values(array_diff(MetaOAuth::REQUIRED_SCOPES['instagram'], $perms)) : [];
        if ($missing !== []) {
            throw DomainException::make('MISSING_PERMISSIONS', __('channels.errors.missing_permissions', ['list' => implode(', ', $missing)]), 422, ['permissions' => $missing]);
        }
        $comments = $enableComments && ($perms === [] || in_array('instagram_business_manage_comments', $perms, true));

        $this->assertNotElsewhere([ChannelType::Instagram], [$account['user_id']]);
        if (! $this->liveHere(ChannelType::Instagram, $account['user_id'])) {
            $this->assertPlanRoom(ChannelType::Instagram, [$account['user_id']]);
        }
        $this->meta(fn () => $this->oauth->subscribeInstagram($account['user_id'], $long['access_token'], MetaOAuth::instagramWebhookFields($comments)));

        $channels = $this->persist($user, [[
            'type' => ChannelType::Instagram,
            'external_id' => $account['user_id'],
            'external_parent_id' => null,
            'name' => $account['name'] ?: $account['username'],
            'username' => $account['username'] ?: null,
            'picture_url' => $account['picture_url'],
            'access_token' => $long['access_token'],
            'token_expires_at' => $long['expires_in'] ? now()->addSeconds($long['expires_in']) : null,
            'scopes' => $perms,
            'settings' => ['comments_enabled' => $comments, 'account_type' => $account['account_type'], 'app_scoped_id' => $account['app_scoped_id'], 'meta_user_id' => $short['user_id']],
        ]]);

        return $this->finish($channels)[0];
    }

    /* ------------------------- WhatsApp Embedded Signup ------------------------- */

    public function whatsappEmbeddedSignup(User $user, string $code, string $wabaId, string $phoneNumberId, bool $coexistence, ?string $businessId = null): Channel
    {
        $this->requireFacebook();
        if (! config('services.meta.wa_es_config_id')) {
            throw DomainException::make('META_NOT_CONFIGURED', __('channels.errors.whatsapp_not_configured'), 503);
        }

        // WhatsApp onboarding slots (Meta's rolling 7-day Embedded Signup cap): a new number needs a free slot or
        // a reservation; reconnecting a number already live here does not count.
        $slots = app(WhatsAppSlots::class);
        $isReconnect = $slots->isReconnect(CurrentWorkspace::get(), $phoneNumberId);
        if (! $isReconnect && ! $slots->canStart(CurrentWorkspace::get())) {
            throw DomainException::make('WHATSAPP_WAITLISTED', __('whatsapp_slots.errors.no_slot'), 409);
        }

        $token = $this->meta(fn () => $this->oauth->exchangeFacebookCode($code))['access_token'];
        $account = $this->meta(fn () => $this->oauth->whatsappAccount($wabaId, $token));
        $phone = $this->meta(fn () => $this->oauth->whatsappPhone($phoneNumberId, $token));
        try {
            $debug = $this->oauth->debugToken($token);
        } catch (MetaApiException) {
            $debug = null;
        }

        $this->assertNotElsewhere([ChannelType::Whatsapp], [$phoneNumberId]);
        if (! $this->liveHere(ChannelType::Whatsapp, $phoneNumberId)) {
            $this->assertPlanRoom(ChannelType::Whatsapp, [$phoneNumberId]);
        }
        $this->meta(fn () => $this->oauth->subscribeWaba($wabaId, $token));

        // Cloud API numbers need registration with a two-step PIN. Coexistence numbers stay on the Business app.
        $pin = null;
        $registered = $coexistence;
        $registrationError = null;
        if (! $coexistence) {
            $pin = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
            try {
                $this->oauth->registerPhone($phoneNumberId, $token, $pin);
                $registered = true;
            } catch (MetaApiException $e) {
                $registrationError = $e->shortCode().' '.$e->getMessage();
                Log::warning('channels.whatsapp.register_failed', ['phone_number_id' => $phoneNumberId, 'error' => $e->shortCode()]);
            }
        }
        // Coexistence: contacts + 6-month history sync (once, within 24 h of onboarding).
        $sync = ['contacts' => null, 'history' => null, 'error' => null];
        if ($coexistence) {
            try {
                $sync['contacts'] = $this->oauth->requestCoexistenceSync($phoneNumberId, $token, 'smb_app_state_sync');
                $sync['history'] = $this->oauth->requestCoexistenceSync($phoneNumberId, $token, 'history');
            } catch (MetaApiException $e) {
                $sync['error'] = $e->shortCode();
            }
        }

        $channels = $this->persist($user, [[
            'type' => ChannelType::Whatsapp,
            'external_id' => $phoneNumberId,
            'external_parent_id' => $wabaId,
            'name' => $phone['verified_name'] ?? $account['name'] ?? $phone['display_phone_number'] ?? $phoneNumberId,
            'username' => $phone['display_phone_number'],
            'picture_url' => null,
            'access_token' => $token,
            'token_expires_at' => $debug['expires_at'] ?? null,
            'scopes' => $debug['scopes'] ?? [],
            'settings' => array_filter([
                'coexistence' => $coexistence,
                'waba_name' => $account['name'],
                'business_id' => $businessId,
                'display_phone_number' => $phone['display_phone_number'],
                'verified_name' => $phone['verified_name'],
                'quality_rating' => $phone['quality_rating'],
                'messaging_tier' => $phone['messaging_tier'],
                'name_status' => $phone['name_status'],
                'registered' => $registered,
                'registration_error' => $registrationError,
                'history_sync' => $coexistence ? ($sync['error'] === null ? 'requested' : 'failed') : null,
                'coexistence_sync' => $coexistence ? $sync : null,
                'encrypted_pin' => $pin !== null ? Crypt::encryptString($pin) : null,
                'meta_user_id' => $debug['user_id'] ?? null,
            ], static fn ($v) => $v !== null),
        ]]);

        if (! $isReconnect) {
            $slots->recordOnboarding(CurrentWorkspace::get(), $channels[0], $user, $phoneNumberId, $wabaId, $coexistence);
        }

        return $this->finish($channels)[0];
    }

    /* --------------------------------- helpers --------------------------------- */

    private function requireFacebook(): void
    {
        if (! $this->oauth->facebookConfigured()) {
            throw DomainException::make('META_NOT_CONFIGURED', __('channels.errors.meta_not_configured'), 503);
        }
    }

    /**
     * Runs a Graph call, mapping Meta failures to a user-facing domain error.
     *
     * @template T
     *
     * @param  callable(): T  $fn
     * @return T
     */
    private function meta(callable $fn): mixed
    {
        try {
            return $fn();
        } catch (MetaApiException $e) {
            Log::warning('channels.connect.meta_error', ['code' => $e->shortCode(), 'kind' => $e->kind->value]);

            throw DomainException::make($e->errorCode() === 'CHANNEL_NEEDS_REAUTH' ? 'MISSING_PERMISSIONS' : 'META_ERROR', __('channels.errors.meta_error', ['code' => $e->shortCode()]), 422);
        }
    }

    /**
     * Live rows (any workspace) for these accounts.
     *
     * @param  list<ChannelType>  $types
     * @param  list<string>  $externalIds
     * @return list<array{workspace_id: string, external_id: string, type: string}>
     */
    private function liveRows(array $types, array $externalIds): array
    {
        if ($externalIds === []) {
            return [];
        }

        return CurrentWorkspace::bypass(fn () => array_values(Channel::query()
            ->whereIn('type', array_map(static fn (ChannelType $t) => $t->value, $types))
            ->whereIn('external_id', $externalIds)
            ->whereNull('disconnected_at')
            ->get(['workspace_id', 'external_id', 'type'])
            ->map(static fn (Channel $c) => ['workspace_id' => (string) $c->workspace_id, 'external_id' => (string) $c->external_id, 'type' => $c->type->value])
            ->all()));
    }

    private function liveHere(ChannelType $type, string $externalId): bool
    {
        return Channel::query()->where('type', $type->value)->where('external_id', $externalId)->whereNull('disconnected_at')->exists();
    }

    /**
     * @param  list<ChannelType>  $types
     * @param  list<string>  $externalIds
     */
    private function assertNotElsewhere(array $types, array $externalIds): void
    {
        $ws = (string) CurrentWorkspace::id();
        foreach ($this->liveRows($types, $externalIds) as $row) {
            if ($row['workspace_id'] !== $ws) {
                throw DomainException::make('CONNECTED_ELSEWHERE', __('channels.errors.connected_elsewhere'), 409);
            }
        }
    }

    /**
     * @param  list<string>  $newExternalIds  accounts that would become NEW connections
     */
    private function assertPlanRoom(ChannelType $type, array $newExternalIds): void
    {
        if ($newExternalIds === [] || ! class_exists(Entitlements::class)) {
            return;
        }
        $e = app(Entitlements::class);
        $ws = CurrentWorkspace::get();
        $key = match ($type) {
            ChannelType::Instagram => 'ig_accounts',
            ChannelType::Whatsapp => 'wa_numbers',
            default => 'fb_pages',
        };
        $remaining = $e->remaining($ws, $key);
        if ($remaining !== null && $remaining < count($newExternalIds)) {
            throw DomainException::make('PLAN_LIMIT_REACHED', __('channels.errors.plan_limit'), 402);
        }
    }

    /**
     * Insert or refresh (reconnect) live channels in the current workspace.
     *
     * @param  list<array<string, mixed>>  $inputs
     * @return list<Channel>
     */
    private function persist(User $user, array $inputs): array
    {
        try {
            return DB::transaction(function () use ($user, $inputs): array {
                $out = [];
                foreach ($inputs as $in) {
                    /** @var ChannelType $type */
                    $type = $in['type'];
                    $existing = Channel::query()->where('type', $type->value)->where('external_id', $in['external_id'])->whereNull('disconnected_at')->lockForUpdate()->first();
                    $channel = $existing ?? new Channel;
                    $before = $existing?->status->value;
                    $channel->forceFill([
                        'type' => $type,
                        'external_id' => $in['external_id'],
                        'external_parent_id' => $in['external_parent_id'],
                        'name' => $in['name'],
                        'username' => $in['username'],
                        'picture_url' => $in['picture_url'],
                        'access_token' => $in['access_token'],
                        'token_expires_at' => $in['token_expires_at'],
                        'scopes' => array_values($in['scopes']),
                        'status' => ChannelStatus::Active,
                        'webhook_subscribed' => true,
                        'settings' => [...(array) ($existing->settings ?? []), ...$in['settings']],
                        'health' => null,
                        'last_error' => null,
                        'last_error_at' => null,
                    ]);
                    if ($existing === null) {
                        $channel->forceFill(['ai_enabled' => true, 'connected_by' => $user->id, 'connected_at' => now()]);
                    }
                    $channel->save();
                    Audit::record($existing ? 'channel.reconnected' : 'channel.connected', $channel, ['type' => $type->value, 'external_id' => $channel->external_id, 'name' => $channel->name]);
                    Realtime::dispatch(new ChannelStatusChanged($channel, $before));
                    $out[] = $channel;
                }

                return $out;
            });
        } catch (UniqueConstraintViolationException) {
            throw DomainException::make('CONNECTED_ELSEWHERE', __('channels.errors.connected_elsewhere'), 409);
        }
    }

    /**
     * Fresh health check (best effort) after connecting.
     *
     * @param  list<Channel>  $channels
     * @return list<Channel>
     */
    private function finish(array $channels): array
    {
        foreach ($channels as $c) {
            try {
                $this->health->handle($c, autoResubscribe: false);
            } catch (Throwable $e) {
                report($e);
            }
        }

        return array_map(static fn (Channel $c) => $c->refresh(), $channels);
    }

    /** Workspace for audit / plan checks (current context). */
    public static function workspace(): Workspace
    {
        return CurrentWorkspace::get();
    }
}
