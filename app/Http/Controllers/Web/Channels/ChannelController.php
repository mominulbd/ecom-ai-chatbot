<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Channels;

use App\Actions\Channels\ChannelOverview;
use App\Actions\Channels\CheckChannelHealth;
use App\Actions\Channels\DisconnectChannel;
use App\Actions\Channels\UpdateChannel;
use App\Http\Controllers\Controller;
use App\Http\Requests\Channels\ChannelRequest;
use App\Http\Requests\Channels\DisconnectChannelRequest;
use App\Http\Requests\Channels\UpdateChannelRequest;
use App\Http\Resources\Channels\ChannelResource;
use App\Models\Channel;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Http\RedirectResponse;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Channels overview (Figma 11 Channels 3:16): status cards, health sheet, connect / reconnect / disconnect.
 */
class ChannelController extends Controller
{
    public function index(ChannelRequest $r, ChannelOverview $overview): Response
    {
        $channels = $overview->channels();

        return Inertia::render('channels/index', [
            'channels' => ChannelResource::collection($channels)->resolve($r),
            'kpis' => $overview->kpis($channels),
            'usage' => fn () => $overview->usage(CurrentWorkspace::get()),
            'meta' => ChannelOverview::metaConfig(),
            'confirmations' => $channels->mapWithKeys(fn (Channel $c) => [(string) $c->id => DisconnectChannelRequest::confirmationFor($c)]),
        ]);
    }

    public function update(UpdateChannelRequest $r, Channel $channel, UpdateChannel $update): RedirectResponse
    {
        $update->handle($channel, $r->validated());

        return back()->with('toast', __('channels.toast.updated'));
    }

    public function health(ChannelRequest $r, Channel $channel, CheckChannelHealth $check): RedirectResponse
    {
        $check->handle($channel);

        return back()->with('toast', __('channels.toast.health_checked'));
    }

    public function destroy(DisconnectChannelRequest $r, Channel $channel, DisconnectChannel $disconnect): RedirectResponse
    {
        $disconnect->handle($channel, $r->validated('reason'));

        return to_route('channels.index')->with('toast', __('channels.toast.disconnected', ['name' => $channel->name]));
    }
}
