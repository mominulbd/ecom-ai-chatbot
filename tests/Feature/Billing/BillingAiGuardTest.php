<?php

declare(strict_types=1);

use App\Actions\Ai\EnsureAiSettings;
use App\Actions\Ai\PersistAiTurn;
use App\Actions\Ai\RunPlaybooksForMessage;
use App\Enums\MemberRole;
use App\Jobs\Ai\GenerateAiReply;
use App\Jobs\Channels\SendOutboundMessage;
use App\Models\Conversation;
use App\Models\Message;
use App\Notifications\Billing\UsageAlert;
use App\Services\Ai\Engine\AgentEngine;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Notification;

require_once __DIR__.'/BillingHelpers.php';

it('stops AI replies (human-only) at zero quota while inbound messages keep arriving, and alerts the owner', function (): void {
    billing_plans();
    Notification::fake();
    Bus::fake([SendOutboundMessage::class]);
    config(['ai-engine.debounce_seconds' => 0]);
    [$owner, $ws] = $this->member(MemberRole::Owner);
    CurrentWorkspace::set($ws);
    app(EnsureAiSettings::class)->handle();
    billing_use($ws, 500); // Growth trial quota 500 → exhausted

    $conversation = Conversation::factory()->create();
    $message = Message::factory()->create([
        'conversation_id' => $conversation->id, 'text' => 'dam koto?', 'content' => ['type' => 'text', 'text' => 'dam koto?'], 'created_at' => now(),
    ]);

    $status = (new GenerateAiReply($conversation->id, $message->id))
        ->handle(app(AgentEngine::class), app(PersistAiTurn::class), app(EnsureAiSettings::class), app(RunPlaybooksForMessage::class));

    expect($status)->toBe('skipped:quota_exhausted')
        ->and(Message::query()->where('conversation_id', $conversation->id)->count())->toBe(1); // inbound stored, no AI reply
    Bus::assertNotDispatched(SendOutboundMessage::class);
    Notification::assertSentTo($owner, UsageAlert::class, fn ($n) => $n->threshold === 100);
});
