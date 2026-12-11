<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Ai;

use App\Actions\Ai\AvailableProviders;
use App\Actions\Ai\EnsureAiSettings;
use App\Actions\Ai\TestLab;
use App\Http\Controllers\Controller;
use App\Http\Requests\Ai\TestMessageRequest;
use App\Http\Requests\Ai\TestSessionRequest;
use App\Http\Resources\Ai\AiSettingsResource;
use App\Http\Resources\Ai\TestSessionResource;
use Illuminate\Http\JsonResponse;
use Inertia\Inertia;
use Inertia\Response;

/** Test Lab: chat with the AI as a customer (real engine, nothing sent). */
class TestLabController extends Controller
{
    public function show(EnsureAiSettings $ensure, AvailableProviders $providers): Response
    {
        return Inertia::render('ai/test-lab', [
            'settings' => AiSettingsResource::make($ensure->handle())->resolve(),
            'providers' => $providers->handle(),
            'channels' => TestLab::CHANNELS,
        ]);
    }

    public function store(TestSessionRequest $r, TestLab $lab): JsonResponse
    {
        $s = $lab->create((string) ($r->validated('channel') ?? 'messenger'), $r->validated('provider'), $r->validated('customer_name'));

        return response()->json(['data' => TestSessionResource::make($s)->resolve()], 201);
    }

    public function update(TestSessionRequest $r, string $session, TestLab $lab): JsonResponse
    {
        return response()->json(['data' => TestSessionResource::make($lab->update($session, $r->validated()))->resolve()]);
    }

    public function reset(TestSessionRequest $r, string $session, TestLab $lab): JsonResponse
    {
        return response()->json(['data' => TestSessionResource::make($lab->reset($session))->resolve()]);
    }

    public function message(TestMessageRequest $r, string $session, TestLab $lab): JsonResponse
    {
        $out = $lab->send($session, (string) $r->validated('text'));

        return response()->json(['data' => ['session' => TestSessionResource::make($out['session'])->resolve(), 'turns' => $out['turns']]]);
    }
}
