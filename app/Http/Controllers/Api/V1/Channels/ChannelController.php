<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Channels;

use App\Actions\Channels\ChannelOverview;
use App\Actions\Channels\CheckChannelHealth;
use App\Actions\Channels\ConnectChannels;
use App\Actions\Channels\DisconnectChannel;
use App\Actions\Channels\UpdateChannel;
use App\Http\Controllers\Controller;
use App\Http\Requests\Channels\ChannelRequest;
use App\Http\Requests\Channels\DisconnectChannelRequest;
use App\Http\Requests\Channels\UpdateChannelRequest;
use App\Http\Requests\Channels\ViewChannelsRequest;
use App\Http\Requests\Channels\WhatsappEmbeddedSignupRequest;
use App\Http\Resources\Channels\ChannelResource;
use App\Models\Channel;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/**
 * Connected channels: status, health, AI toggle, disconnect. Realtime: `channel.updated` on
 * `private-workspace.{workspaceId}` (payload = Channel).
 *
 * @tags Channels
 */
class ChannelController extends Controller
{
    /**
     * List channels.
     *
     * Live channels with health (`health.state`: healthy | warning | broken), today's message count and an
     * 8-bucket sparkline (`stats`). `meta.kpis` and `meta.usage` mirror the web overview.
     */
    public function index(ViewChannelsRequest $r, ChannelOverview $overview): AnonymousResourceCollection
    {
        $channels = $overview->channels();

        return ChannelResource::collection($channels)->additional(['meta' => [
            'kpis' => $overview->kpis($channels),
            'usage' => $overview->usage(CurrentWorkspace::get()),
        ]]);
    }

    /**
     * Show a channel.
     */
    public function show(ViewChannelsRequest $r, Channel $channel): ChannelResource
    {
        return ChannelResource::make($channel->load('connectedBy'));
    }

    /**
     * Update a channel.
     *
     * Toggle the AI for this channel or rename it. Owner / admin.
     */
    public function update(UpdateChannelRequest $r, Channel $channel, UpdateChannel $update): ChannelResource
    {
        return ChannelResource::make($update->handle($channel, $r->validated()));
    }

    /**
     * Run a health check.
     *
     * Checks the token and webhook subscription now (re-subscribes when missing) and returns the channel.
     */
    public function health(ChannelRequest $r, Channel $channel, CheckChannelHealth $check): ChannelResource
    {
        $check->handle($channel);

        return ChannelResource::make($channel->refresh());
    }

    /**
     * Disconnect a channel.
     *
     * `confirm` must be the last 4 digits of the number / page id. History is kept; the token is wiped.
     */
    public function destroy(DisconnectChannelRequest $r, Channel $channel, DisconnectChannel $disconnect): ChannelResource
    {
        return ChannelResource::make($disconnect->handle($channel, $r->validated('reason')));
    }

    /**
     * Connect WhatsApp (Embedded Signup).
     *
     * Send the `code` from the Embedded Signup popup with the WABA id and phone number id from its
     * `WA_EMBEDDED_SIGNUP` message. `coexistence` = the number stays on the WhatsApp Business app.
     */
    public function whatsappSignup(WhatsappEmbeddedSignupRequest $r, ConnectChannels $connect): ChannelResource
    {
        return ChannelResource::make($connect->whatsappEmbeddedSignup($r->user(), $r->validated('code'), $r->validated('waba_id'), $r->validated('phone_number_id'), $r->boolean('coexistence'), $r->validated('business_id')));
    }

    /**
     * Meta connect settings.
     *
     * Public SDK settings (app id, Graph version, configuration ids) and which flows are available.
     *
     * @return array{data: array<string, mixed>}
     */
    public function config(ViewChannelsRequest $r): array
    {
        return ['data' => ChannelOverview::metaConfig()];
    }
}
