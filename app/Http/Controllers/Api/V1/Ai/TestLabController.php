<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Ai;

use App\Actions\Ai\TestLab;
use App\Http\Controllers\Controller;
use App\Http\Requests\Ai\TestMessageRequest;
use App\Http\Requests\Ai\TestSessionRequest;
use App\Http\Resources\Ai\TestSessionResource;
use Illuminate\Http\JsonResponse;

/**
 * Test Lab: chat with the workspace AI as a customer. Uses the real engine (tools, verifier, handoff rules) but
 * nothing is sent to a channel or saved as an order. Sessions expire after 24 hours.
 *
 * @tags Ai
 */
class TestLabController extends Controller
{
    /** Start a session (`channel`: messenger | instagram | whatsapp | fb_comments; optional `provider` override). */
    public function store(TestSessionRequest $r, TestLab $lab): JsonResponse
    {
        $s = $lab->create((string) ($r->validated('channel') ?? 'messenger'), $r->validated('provider'), $r->validated('customer_name'));

        return TestSessionResource::make($s)->response()->setStatusCode(201);
    }

    /** Get a session with all turns. */
    public function show(string $session, TestLab $lab): TestSessionResource
    {
        return TestSessionResource::make($lab->find($session));
    }

    /** Change channel / provider override / customer name. */
    public function update(TestSessionRequest $r, string $session, TestLab $lab): TestSessionResource
    {
        return TestSessionResource::make($lab->update($session, $r->validated()));
    }

    /** Clear the conversation. */
    public function reset(string $session, TestLab $lab): TestSessionResource
    {
        return TestSessionResource::make($lab->reset($session));
    }

    /**
     * Send a customer message.
     *
     * Runs one AI turn and returns the new turns (`customer` + `ai` or `system`). AI turns include `debug`:
     * provider, model, tool calls, sources, verifier result, handoff decision, tokens and cost.
     */
    public function message(TestMessageRequest $r, string $session, TestLab $lab): JsonResponse
    {
        $out = $lab->send($session, (string) $r->validated('text'));

        return response()->json(['data' => ['session' => TestSessionResource::make($out['session'])->resolve(), 'turns' => $out['turns']]]);
    }
}
