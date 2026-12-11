<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Ai;

use App\Actions\Ai\AvailableProviders;
use App\Actions\Ai\EnsureAiSettings;
use App\Actions\Ai\UpdateAiSettings;
use App\Actions\Ai\UsageSummary;
use App\Http\Controllers\Controller;
use App\Http\Requests\Ai\UpdateAiSettingsRequest;
use App\Http\Requests\Ai\UsageSummaryRequest;
use App\Http\Resources\Ai\AiSettingsResource;
use App\Models\Channel;
use App\Support\Audit;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

/** AI Agent page: persona, language, provider/model, behaviour rules, handoff rules, hours, channels, usage. */
class AiSettingsController extends Controller
{
    public function index(): RedirectResponse
    {
        return to_route('ai.persona');
    }

    public function show(Request $r, EnsureAiSettings $ensure, AvailableProviders $providers, UsageSummary $usage): Response
    {
        $workspace = CurrentWorkspace::get();

        return Inertia::render('ai/agent', [
            'settings' => AiSettingsResource::make($ensure->handle())->resolve(),
            'providers' => $providers->handle(),
            'channels' => Channel::query()->get()->map(fn (Channel $c): array => [
                'id' => (string) $c->id,
                'type' => $c->type->value,
                'name' => (string) ($c->name ?? $c->type->value),
                'ai_enabled' => (bool) ($c->ai_enabled ?? true),
            ])->values(),
            'usage' => Inertia::defer(fn (): array => $usage->handle($workspace, '30d')),
            'canManage' => Gate::allows('manage-workspace'),
            'tab' => in_array($r->query('tab'), ['persona', 'instructions', 'guardrails', 'model', 'hours', 'channels', 'usage'], true) ? $r->query('tab') : 'persona',
        ]);
    }

    public function update(UpdateAiSettingsRequest $r, UpdateAiSettings $update): RedirectResponse
    {
        $update->handle($r->user(), $r->settings(), $r->file('avatar'));

        return back()->with('toast', __('ai.toast.saved'));
    }

    public function channel(Request $r, Channel $channel): RedirectResponse
    {
        Gate::authorize('manage-workspace');
        $data = $r->validate(['ai_enabled' => ['required', 'boolean']]);
        $channel->forceFill(['ai_enabled' => (bool) $data['ai_enabled']])->save();
        Audit::record('ai.channel_toggled', $channel, ['ai_enabled' => (bool) $data['ai_enabled']]);

        return back()->with('toast', __('ai.toast.saved'));
    }

    public function usage(UsageSummaryRequest $r, UsageSummary $usage): JsonResponse
    {
        return response()->json(['data' => $usage->handle(CurrentWorkspace::get(), $r->period())]);
    }
}
