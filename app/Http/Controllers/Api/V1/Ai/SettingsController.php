<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Ai;

use App\Actions\Ai\AvailableProviders;
use App\Actions\Ai\EnsureAiSettings;
use App\Actions\Ai\UpdateAiSettings;
use App\Actions\Ai\UsageSummary;
use App\Http\Controllers\Controller;
use App\Http\Requests\Ai\UpdateAiSettingsRequest;
use App\Http\Requests\Ai\UsageSummaryRequest;
use App\Http\Resources\Ai\AiSettingsResource;
use App\Http\Resources\Ai\UsageSummaryResource;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Http\JsonResponse;

/**
 * AI agent settings and usage.
 *
 * @tags Ai
 */
class SettingsController extends Controller
{
    /**
     * Get AI settings.
     *
     * Persona, language policy, disclosure, provider + model tier, behaviour rules, guardrails / handoff rules,
     * working hours and per-channel switches.
     */
    public function show(EnsureAiSettings $ensure): AiSettingsResource
    {
        return AiSettingsResource::make($ensure->handle());
    }

    /**
     * Update AI settings.
     *
     * Partial update (owner/admin). Send multipart/form-data with `avatar` to change the assistant avatar.
     * `provider` must be one of the providers with `configured: true` (or null for the platform default).
     */
    public function update(UpdateAiSettingsRequest $r, UpdateAiSettings $update): AiSettingsResource
    {
        return AiSettingsResource::make($update->handle($r->user(), $r->settings(), $r->file('avatar')));
    }

    /**
     * List AI providers.
     *
     * OpenAI, Anthropic Claude, Google Gemini and xAI Grok with `configured` (API key present), the model per tier
     * (small | standard | pro) and the platform default.
     */
    public function providers(AvailableProviders $providers): JsonResponse
    {
        return response()->json(['data' => $providers->handle()]);
    }

    /**
     * AI usage summary.
     *
     * Replies, tokens and cost (USD micros and BDT at the configured rate) per provider, purpose and day.
     */
    public function usage(UsageSummaryRequest $r, UsageSummary $usage): UsageSummaryResource
    {
        return UsageSummaryResource::make($usage->handle(CurrentWorkspace::get(), $r->period()));
    }
}
