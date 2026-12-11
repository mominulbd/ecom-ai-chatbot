<?php

declare(strict_types=1);

use App\Actions\Ai\EnsurePlaybooks;
use App\Actions\Ai\SaveKnowledgeItem;
use App\Actions\Ai\UsageSummary;
use App\Enums\EmbeddingStatus;
use App\Enums\KnowledgeDocStatus;
use App\Enums\MemberRole;
use App\Models\AiSetting;
use App\Models\AiUsageEvent;
use App\Models\KnowledgeChunk;
use App\Models\KnowledgeDocument;
use App\Models\KnowledgeItem;
use App\Models\Message;
use App\Models\Playbook;
use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Laravel\Ai\Embeddings;
use Laravel\Ai\StructuredAnonymousAgent;

beforeEach(function (): void {
    config([
        'ai-models.order' => ['openai', 'anthropic', 'gemini', 'xai'],
        'ai.providers.openai.key' => 'sk-test',
        'ai.providers.anthropic.key' => 'sk-ant-test',
        'ai.providers.gemini.key' => null,
        'ai.providers.xai.key' => null,
        'ai-models.embeddings.order' => ['openai'],
        'ai-engine.knowledge.disk' => 'knowledge-test',
        'filesystems.disks.knowledge-test' => ['driver' => 'local', 'root' => storage_path('framework/testing/knowledge')],
    ]);
    Storage::fake('knowledge-test');
    Embeddings::fake();
});

function otherWorkspaceItem(): KnowledgeItem
{
    $other = Workspace::factory()->create();

    return CurrentWorkspace::runAs($other, fn () => KnowledgeItem::query()->create(['question' => 'Other?', 'answer' => 'Secret', 'tags' => []]));
}

// --- Web (Inertia) ---------------------------------------------------------------------------------------------

it('renders the AI pages for members', function (string $route, string $component): void {
    $this->actingAsMember(MemberRole::Agent);

    $this->get(route($route))->assertOk()->assertInertia(fn (Assert $page) => $page->component($component));
})->with([
    ['ai.persona', 'ai/agent'],
    ['ai.knowledge', 'ai/knowledge'],
    ['ai.test-lab', 'ai/test-lab'],
    ['ai.playbooks', 'ai/playbooks'],
]);

it('saves persona, guardrails, rules and hours from the settings page', function (): void {
    [, $ws] = $this->actingAsMember();

    $this->patch(route('ai.settings.update'), [
        'assistant_name' => 'সারা',
        'tone' => 'warm',
        'reply_language' => 'banglish',
        'disclosure_text' => 'আমি সারা, AI সহকারী।',
        'provider' => 'anthropic',
        'model_tier' => 'pro',
        'rules' => [['when' => 'discount chay', 'then' => 'dam fixed bolbe']],
        'guardrails' => ['blocked_topics' => ['রাজনীতি'], 'escalation' => 'cautious'],
        'working_hours' => ['enabled' => true, 'days' => ['fri' => ['open' => false]]],
        'channels' => ['whatsapp' => false],
    ])->assertRedirect()->assertSessionHasNoErrors();

    $s = AiSetting::query()->withoutGlobalScopes()->where('workspace_id', $ws->id)->sole();
    expect($s->assistant_name)->toBe('সারা')
        ->and($s->provider?->value)->toBe('anthropic')
        ->and($s->rules[0]['when'])->toBe('discount chay')
        ->and($s->guardrails['blocked_topics'])->toBe(['রাজনীতি'])
        ->and($s->guardrails['escalation'])->toBe('cautious')
        ->and($s->working_hours['days']['fri']['open'])->toBeFalse()
        ->and($s->working_hours['days']['sat']['open'])->toBeTrue()
        ->and($s->channels['whatsapp'])->toBeFalse();
});

it('validates settings: unconfigured provider, short disclosure, bad tone', function (): void {
    $this->actingAsMember();

    $this->patch(route('ai.settings.update'), ['provider' => 'xai', 'disclosure_text' => 'AI', 'tone' => 'angry'])
        ->assertSessionHasErrors(['provider', 'disclosure_text', 'tone']);
});

it('lets agents view but not change AI settings, knowledge or playbooks', function (): void {
    [, $ws] = $this->actingAsMember(MemberRole::Agent);
    $item = CurrentWorkspace::runAs($ws, fn () => KnowledgeItem::query()->create(['question' => 'Q?', 'answer' => 'A', 'tags' => []]));
    $playbook = CurrentWorkspace::runAs($ws, fn () => app(EnsurePlaybooks::class)->handle()->first());

    $this->patch(route('ai.settings.update'), ['tone' => 'warm'])->assertForbidden();
    $this->post(route('ai.knowledge.items.store'), ['question' => 'Q2?', 'answer' => 'A'])->assertForbidden();
    $this->delete(route('ai.knowledge.items.destroy', $item))->assertForbidden();
    $this->patch(route('ai.playbooks.update', $playbook), ['enabled' => true])->assertForbidden();
});

it('creates, updates and deletes Q&A items (embedded in the background)', function (): void {
    [, $ws] = $this->actingAsMember();

    $this->post(route('ai.knowledge.items.store'), ['question' => 'ঢাকায় ডেলিভারি চার্জ কত?', 'answer' => '৳৭০', 'tags' => ['ডেলিভারি']])->assertRedirect();
    $item = KnowledgeItem::query()->withoutGlobalScopes()->where('workspace_id', $ws->id)->sole();
    expect($item->embedding_status)->toBe(EmbeddingStatus::Ready)
        ->and(KnowledgeChunk::query()->withoutGlobalScopes()->where('item_id', $item->id)->whereNotNull('embedding')->count())->toBe(1);

    $this->patch(route('ai.knowledge.items.update', $item), ['answer' => '৳৮০'])->assertRedirect();
    expect($item->fresh()->answer)->toBe('৳৮০');

    $this->delete(route('ai.knowledge.items.destroy', $item))->assertRedirect();
    expect(KnowledgeItem::query()->withoutGlobalScopes()->whereKey($item->id)->exists())->toBeFalse();
});

it('returns 404 for another workspace\'s knowledge', function (): void {
    $this->actingAsMember();
    $foreign = otherWorkspaceItem();

    $this->patch(route('ai.knowledge.items.update', $foreign), ['answer' => 'x'])->assertNotFound();
    $this->delete(route('ai.knowledge.items.destroy', $foreign))->assertNotFound();
});

it('uploads a document, extracts, chunks and embeds it', function (): void {
    [, $ws] = $this->actingAsMember();
    $text = str_repeat("রিটার্ন পলিসি: পণ্য হাতে পাওয়ার ৩ দিনের মধ্যে ফেরত দেওয়া যায়।\n\n", 40);

    $this->post(route('ai.knowledge.documents.store'), ['file' => UploadedFile::fake()->createWithContent('return-policy.txt', $text)])->assertRedirect()->assertSessionHasNoErrors();

    $doc = KnowledgeDocument::query()->withoutGlobalScopes()->where('workspace_id', $ws->id)->sole();
    expect($doc->status)->toBe(KnowledgeDocStatus::Ready)
        ->and($doc->chunk_count)->toBeGreaterThan(1)
        ->and(KnowledgeChunk::query()->withoutGlobalScopes()->where('document_id', $doc->id)->whereNotNull('embedding')->count())->toBe($doc->chunk_count);
});

it('rejects unsupported uploads', function (): void {
    $this->actingAsMember();

    $this->post(route('ai.knowledge.documents.store'), ['file' => UploadedFile::fake()->create('virus.exe', 10)])->assertSessionHasErrors('file');
});

it('previews knowledge search results', function (): void {
    [, $ws] = $this->actingAsMember();
    CurrentWorkspace::runAs($ws, fn () => app(SaveKnowledgeItem::class)->handle(null, auth()->user(), ['question' => 'delivery charge koto?', 'answer' => 'Dhaka ৳70']));

    $this->getJson(route('ai.knowledge.search', ['query' => 'delivery charge']))
        ->assertOk()
        ->assertJsonPath('data.results.0.kind', 'knowledge_item');
});

it('runs a test lab conversation with the real engine and nothing sent', function (): void {
    $this->actingAsMember(MemberRole::Agent);
    StructuredAnonymousAgent::fake(fn () => ['reply' => 'Ji, bolun!', 'confidence' => 0.9, 'needs_human' => false, 'reason' => '', 'product_ids' => [], 'quick_replies' => [], 'intent' => 'greeting']);

    $id = $this->postJson(route('ai.test-lab.sessions.store'), ['channel' => 'messenger'])->assertCreated()->json('data.id');
    $res = $this->postJson(route('ai.test-lab.sessions.messages', $id), ['text' => 'hello'])->assertOk();

    $res->assertJsonPath('data.turns.0.role', 'customer')
        ->assertJsonPath('data.turns.1.role', 'ai')
        ->assertJsonPath('data.turns.1.debug.provider', 'openai');
    expect(Message::query()->withoutGlobalScopes()->count())->toBe(0);

    $this->postJson(route('ai.test-lab.sessions.messages', $id), ['text' => ''])->assertUnprocessable();
    $this->postJson(route('ai.test-lab.sessions.messages', 'missing'), ['text' => 'hi'])->assertNotFound();
});

it('updates playbooks (off by default) and validates their config', function (): void {
    [, $ws] = $this->actingAsMember();
    $this->get(route('ai.playbooks'))->assertOk()->assertInertia(fn (Assert $p) => $p->has('playbooks', 2)->where('playbooks.0.enabled', false));
    $comment = Playbook::query()->withoutGlobalScopes()->where('workspace_id', $ws->id)->where('key', 'comment_reply_dm')->sole();

    $this->patch(route('ai.playbooks.update', $comment), ['enabled' => true, 'config' => ['trigger' => 'keywords', 'keywords' => ['dam']]])->assertRedirect()->assertSessionHasNoErrors();
    expect($comment->fresh()->enabled)->toBeTrue()->and($comment->fresh()->config['keywords'])->toBe(['dam']);

    $this->patch(route('ai.playbooks.update', $comment), ['config' => ['trigger' => 'sometimes']])->assertSessionHasErrors('config.trigger');
});

// --- Mobile API -------------------------------------------------------------------------------------------------

it('serves settings, providers and usage over the API', function (): void {
    [, $ws] = $this->apiAsMember();
    CurrentWorkspace::runAs($ws, function () use ($ws): void {
        AiUsageEvent::query()->create(['workspace_id' => $ws->id, 'purpose' => 'reply', 'operation' => 'structured', 'provider' => 'openai', 'model' => 'm', 'input_tokens' => 1000, 'output_tokens' => 100, 'cost_usd_micros' => 2_000_000, 'success' => true, 'is_reply' => true]);
        AiUsageEvent::query()->create(['workspace_id' => $ws->id, 'purpose' => 'reply', 'operation' => 'structured', 'provider' => 'anthropic', 'model' => 'm', 'input_tokens' => 500, 'output_tokens' => 50, 'cost_usd_micros' => 1_000_000, 'success' => true, 'is_reply' => true]);
    });
    config(['ai-engine.usd_to_bdt' => 120]);

    $this->getJson('/api/v1/ai/settings')->assertOk()->assertJsonPath('data.reply_language', 'auto');
    $this->getJson('/api/v1/ai/providers')->assertOk()->assertJsonPath('data.default', 'openai')->assertJsonPath('data.providers.3.configured', false);
    $this->getJson('/api/v1/ai/usage?period=7d')->assertOk()
        ->assertJsonPath('data.replies', 2)
        ->assertJsonPath('data.cost_bdt', 360)
        ->assertJsonPath('data.by_provider.0.provider', 'openai');
    $this->patchJson('/api/v1/ai/settings', ['tone' => 'professional'])->assertOk()->assertJsonPath('data.tone', 'professional');
    $this->patchJson('/api/v1/ai/settings', ['model_tier' => 'huge'])->assertUnprocessable()->assertJsonValidationErrors('model_tier');
});

it('denies API settings changes to agents', function (): void {
    $this->apiAsMember(MemberRole::Agent);

    $this->getJson('/api/v1/ai/settings')->assertOk();
    $this->patchJson('/api/v1/ai/settings', ['tone' => 'warm'])->assertForbidden();
    $this->postJson('/api/v1/ai/knowledge/items', ['question' => 'Q?', 'answer' => 'A'])->assertForbidden();
});

it('manages knowledge items over the API with cursor pagination and tenant isolation', function (): void {
    $this->apiAsMember();
    $foreign = otherWorkspaceItem();

    $id = $this->postJson('/api/v1/ai/knowledge/items', ['question' => 'bKash number?', 'answer' => '017...'])->assertCreated()->json('data.id');
    $this->postJson('/api/v1/ai/knowledge/items', ['question' => ''])->assertUnprocessable()->assertJsonValidationErrors(['question', 'answer']);
    $this->getJson('/api/v1/ai/knowledge/items?per_page=1')->assertOk()->assertJsonCount(1, 'data')->assertJsonStructure(['data', 'links', 'meta' => ['next_cursor']]);
    $this->patchJson("/api/v1/ai/knowledge/items/{$id}", ['is_active' => false])->assertOk()->assertJsonPath('data.is_active', false);
    $this->getJson("/api/v1/ai/knowledge/items/{$foreign->id}")->assertNotFound();
    $this->deleteJson("/api/v1/ai/knowledge/items/{$foreign->id}")->assertNotFound();
    $this->deleteJson("/api/v1/ai/knowledge/items/{$id}")->assertNoContent();
});

it('uploads documents, runs the test lab and edits playbooks over the API', function (): void {
    [, $ws] = $this->apiAsMember();
    StructuredAnonymousAgent::fake(fn () => ['reply' => 'Hello!', 'confidence' => 0.9, 'needs_human' => false, 'reason' => '', 'product_ids' => [], 'quick_replies' => [], 'intent' => 'greeting']);

    $this->postJson('/api/v1/ai/knowledge/documents', ['file' => UploadedFile::fake()->createWithContent('faq.md', "# Size\n\nM = 38, L = 40")])
        ->assertCreated()->assertJsonPath('data.file_name', 'faq.md');
    $this->getJson('/api/v1/ai/knowledge/documents')->assertOk()->assertJsonPath('data.0.status', 'ready');

    $session = $this->postJson('/api/v1/ai/test-lab/sessions', ['channel' => 'whatsapp', 'provider' => 'anthropic'])->assertCreated()->json('data');
    $this->postJson("/api/v1/ai/test-lab/sessions/{$session['id']}/messages", ['text' => 'What is the price?'])
        ->assertOk()->assertJsonPath('data.turns.1.debug.provider', 'anthropic');
    $this->getJson("/api/v1/ai/test-lab/sessions/{$session['id']}")->assertOk()->assertJsonCount(2, 'data.turns');

    $list = $this->getJson('/api/v1/ai/playbooks')->assertOk()->assertJsonCount(2, 'data')->json('data');
    $welcome = collect($list)->firstWhere('key', 'welcome');
    $this->patchJson("/api/v1/ai/playbooks/{$welcome['id']}", ['enabled' => true, 'config' => ['message' => 'Swagotom!']])
        ->assertOk()->assertJsonPath('data.enabled', true)->assertJsonPath('data.config.message', 'Swagotom!');
    $this->getJson('/api/v1/ai/playbooks/runs')->assertOk()->assertJsonStructure(['data', 'meta']);
});

it('summarises usage periods', function (): void {
    [$from, $to, $key] = UsageSummary::range('this_month');
    expect($key)->toBe('this_month')->and($from->lt($to))->toBeTrue();
    expect(UsageSummary::range(['2026-12-01', '2026-12-05'])[2])->toBe('custom');
});
