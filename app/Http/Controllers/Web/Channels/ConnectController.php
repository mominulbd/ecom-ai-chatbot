<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Channels;

use App\Actions\Channels\ChannelOverview;
use App\Actions\Channels\ConnectChannels;
use App\Exceptions\DomainException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Channels\ChannelRequest;
use App\Http\Requests\Channels\ConnectFacebookPagesRequest;
use App\Http\Requests\Channels\WhatsappEmbeddedSignupRequest;
use Illuminate\Http\RedirectResponse;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\Response as SymfonyResponse;

/**
 * Meta connect flows (Figma 11 Channels / Connect flows 41:1087): Facebook Login for Business (page picker),
 * Instagram Login, WhatsApp Embedded Signup (JS SDK popup, posted here).
 */
class ConnectController extends Controller
{
    public function facebookStart(ChannelRequest $r, ConnectChannels $connect): SymfonyResponse
    {
        return Inertia::location($connect->facebookStart($r->user(), route('channels.facebook.callback')));
    }

    public function facebookCallback(ChannelRequest $r, ConnectChannels $connect): Response|RedirectResponse
    {
        if ($r->filled('error') || ! $r->filled('code')) {
            return to_route('channels.index')->with('toast', ['type' => 'error', 'message' => __('channels.errors.cancelled')]);
        }
        try {
            $result = $connect->facebookCallback($r->user(), (string) $r->query('code'), $r->query('state'), route('channels.facebook.callback'));
        } catch (DomainException $e) {
            return Inertia::render('channels/connect/facebook', ['error' => ['code' => $e->errorCode, 'message' => $e->getMessage()], 'session' => null, 'pages' => [], 'missing_permissions' => []]);
        }

        return Inertia::render('channels/connect/facebook', [...$result, 'error' => null]);
    }

    public function facebookConnect(ConnectFacebookPagesRequest $r, ConnectChannels $connect): RedirectResponse
    {
        $channels = $connect->facebookConnectPages($r->user(), $r->validated('session'), $r->validated('page_ids'), $r->boolean('enable_comments', true));

        return to_route('channels.index')->with('toast', __('channels.toast.connected', ['name' => $channels[0]->name ?? '']));
    }

    public function instagramStart(ChannelRequest $r, ConnectChannels $connect): SymfonyResponse
    {
        return Inertia::location($connect->instagramStart($r->user(), route('channels.instagram.callback')));
    }

    public function instagramCallback(ChannelRequest $r, ConnectChannels $connect): Response|RedirectResponse
    {
        if ($r->filled('error') || ! $r->filled('code')) {
            return to_route('channels.index')->with('toast', ['type' => 'error', 'message' => __('channels.errors.cancelled')]);
        }
        try {
            $channel = $connect->instagramCallback($r->user(), (string) $r->query('code'), $r->query('state'), route('channels.instagram.callback'));
        } catch (DomainException $e) {
            return Inertia::render('channels/connect/instagram', ['error' => ['code' => $e->errorCode, 'message' => $e->getMessage()]]);
        }

        return to_route('channels.index')->with('toast', __('channels.toast.connected', ['name' => $channel->username ? '@'.$channel->username : $channel->name]));
    }

    public function whatsappSignup(WhatsappEmbeddedSignupRequest $r, ConnectChannels $connect): RedirectResponse
    {
        $channel = $connect->whatsappEmbeddedSignup($r->user(), $r->validated('code'), $r->validated('waba_id'), $r->validated('phone_number_id'), $r->boolean('coexistence'), $r->validated('business_id'));

        return to_route('channels.index')->with('toast', __('channels.toast.connected', ['name' => $channel->username ?? $channel->name]));
    }

    /**
     * Meta SDK settings (no secrets) for the connect dialogs.
     *
     * @return array{app_id: ?string, graph_version: string, flb_config_id: ?string, wa_es_config_id: ?string, facebook: bool, instagram: bool, whatsapp: bool}
     */
    public static function config(): array
    {
        return ChannelOverview::metaConfig();
    }
}
