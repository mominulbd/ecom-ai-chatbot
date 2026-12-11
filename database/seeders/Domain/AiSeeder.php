<?php

declare(strict_types=1);

namespace Database\Seeders\Domain;

use App\Enums\AiTone;
use App\Enums\EmbeddingStatus;
use App\Enums\Honorific;
use App\Enums\KnowledgeDocStatus;
use App\Enums\KnowledgeSourceType;
use App\Enums\MediaKind;
use App\Enums\MediaStatus;
use App\Enums\ModelTier;
use App\Enums\PlaybookKey;
use App\Enums\ReplyLanguage;
use App\Models\AiSetting;
use App\Models\AiUsageEvent;
use App\Models\KnowledgeChunk;
use App\Models\KnowledgeDocument;
use App\Models\KnowledgeItem;
use App\Models\MediaAsset;
use App\Models\Playbook;
use App\Models\User;
use App\Models\Workspace;
use App\Services\Ai\Engine\Guardrails;
use App\Services\Ai\Engine\PlaybookConfig;
use App\Services\Ai\Engine\TextChunker;
use App\Services\Ai\Engine\WorkingHours;
use App\Support\Tenancy\CurrentWorkspace;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * AI demo data for Demo Fashion BD: persona "সারা", 15 Q&A (delivery charge, returns, sizes, bKash/COD), one
 * processed "return policy" document with chunks (fake deterministic embeddings), the welcome + comment playbooks
 * configured but OFF, and ~30 days of usage events across OpenAI, Claude, Gemini and Grok.
 *
 * Idempotent (keyed by question / title / usage marker). Run alone with
 * `php artisan db:seed --class='Database\Seeders\Domain\AiSeeder'`.
 */
class AiSeeder extends Seeder
{
    private const string FAKE_MODEL = 'seed-fake-embedding';

    private const string USAGE_MARKER = 'seed:ai-domain';

    public function run(): void
    {
        $ws = CurrentWorkspace::check() ? CurrentWorkspace::get() : Workspace::query()->where('slug', DatabaseSeeder::DEMO_SLUG)->first();
        if (! $ws) {
            $this->command?->warn('AiSeeder: demo workspace not found, run the DatabaseSeeder first.');

            return;
        }

        CurrentWorkspace::runAs($ws, function (Workspace $ws): void {
            $owner = User::query()->where('email', 'owner@demo.test')->first();
            $this->settings($ws, $owner);
            $this->knowledgeItems($owner);
            $this->document($ws, $owner);
            $this->playbooks();
            $this->usage($ws);
        });
    }

    private function settings(Workspace $ws, ?User $owner): void
    {
        $s = AiSetting::query()->firstOrNew([]);
        $s->fill([
            'enabled' => true,
            'provider' => null,
            'model_tier' => ModelTier::Standard,
            'business_name' => $ws->name,
            'business_type' => 'পোশাক ও ফ্যাশন',
            'business_description' => 'ঢাকাভিত্তিক অনলাইন ফ্যাশন শপ — শাড়ি, থ্রি-পিস, কুর্তি ও পাঞ্জাবি। সারা দেশে ক্যাশ অন ডেলিভারি।',
            'assistant_name' => 'সারা',
            'tone' => AiTone::Friendly,
            'honorific' => Honorific::Apni,
            'reply_language' => ReplyLanguage::Auto,
            'greeting' => 'আসসালামু আলাইকুম! Demo Fashion BD-তে স্বাগতম। কীভাবে সাহায্য করতে পারি?',
            'custom_instructions' => "আমরা শুধু অরিজিনাল দেশি কাপড় বিক্রি করি।\n৳৩,০০০-এর বেশি অর্ডারে ঢাকার ভেতরে ফ্রি ডেলিভারির কথা বলবে।",
            'disclosure_text' => "আমি সারা, {$ws->name}-এর AI সহকারী। যেকোনো সময় 'agent' লিখে আমাদের টিমের সাথে কথা বলতে পারেন।",
            'disclosure_enabled' => true,
            'rules' => [
                ['id' => 'seed-rule-discount', 'when' => 'কাস্টমার দাম কমাতে বলে', 'then' => 'বলবে দাম ফিক্সড, তবে ৳৩,০০০-এর বেশি অর্ডারে ঢাকায় ফ্রি ডেলিভারি', 'enabled' => true],
                ['id' => 'seed-rule-wholesale', 'when' => 'কাস্টমার পাইকারি বা ১০+ পিস চায়', 'then' => 'মানুষের কাছে হস্তান্তর করবে', 'enabled' => true],
            ],
            'guardrails' => Guardrails::normalize([
                'blocked_topics' => ['রাজনীতি', 'ধর্মীয় বিতর্ক', 'অন্য দোকানের দাম'],
                'decline_message' => 'দুঃখিত, এ বিষয়ে আমি সাহায্য করতে পারছি না। আমাদের পোশাক বা অর্ডার নিয়ে কিছু জানতে চাইলে বলুন।',
                'handoff_keywords' => ['ম্যানেজার', 'manager'],
                'human_approval_above_minor' => 1_000_000,
            ]),
            'working_hours' => WorkingHours::normalize(['enabled' => false]),
            'voice_notes_enabled' => true,
            'comments_enabled' => true,
            'channels' => ['messenger' => true, 'instagram' => true, 'whatsapp' => true],
            'updated_by' => $owner?->id,
        ])->save();
    }

    private function knowledgeItems(?User $owner): void
    {
        $qa = [
            ['ঢাকার ভেতরে ডেলিভারি চার্জ কত?', 'ঢাকা সিটির ভেতরে ডেলিভারি চার্জ ৳৭০। সাধারণত ১-২ দিনে পৌঁছে যায়।', ['ডেলিভারি']],
            ['ঢাকার বাইরে ডেলিভারি চার্জ কত?', 'ঢাকার বাইরে সারা দেশে ডেলিভারি চার্জ ৳১৩০। ৩-৫ কর্মদিবস লাগে।', ['ডেলিভারি']],
            ['ফ্রি ডেলিভারি আছে?', '৳৩,০০০-এর বেশি অর্ডারে ঢাকার ভেতরে ডেলিভারি ফ্রি।', ['ডেলিভারি', 'অফার']],
            ['ডেলিভারি কোন কুরিয়ারে হয়?', 'আমরা Steadfast ও Pathao কুরিয়ারে পাঠাই। অর্ডার কনফার্মের পর ট্র্যাকিং নম্বর SMS-এ পাবেন।', ['ডেলিভারি']],
            ['রিটার্ন পলিসি কী?', 'পণ্য হাতে পাওয়ার ৩ দিনের মধ্যে রিটার্ন করা যায়, যদি ট্যাগ ও প্যাকেট ঠিক থাকে। ডেলিভারি চার্জ ফেরতযোগ্য নয়।', ['রিটার্ন']],
            ['ভুল বা ড্যামেজ পণ্য পেলে কী করব?', 'ডেলিভারির ২৪ ঘণ্টার মধ্যে ছবিসহ ইনবক্সে জানান। আমরা নিজ খরচে বদলে দেব।', ['রিটার্ন', 'অভিযোগ']],
            ['রিফান্ড কতদিনে পাব?', 'রিটার্ন পণ্য আমাদের হাতে পৌঁছানোর ৩-৫ কর্মদিবসের মধ্যে bKash-এ রিফান্ড দেওয়া হয়।', ['রিটার্ন', 'পেমেন্ট']],
            ['সাইজ কীভাবে বুঝব?', 'M = বুক ৩৮", L = বুক ৪০", XL = বুক ৪২", XXL = বুক ৪৪"। পাঞ্জাবির লম্বা ৪০-৪৪"।', ['সাইজ']],
            ['থ্রি-পিস কি আনস্টিচড?', 'আমাদের বেশিরভাগ থ্রি-পিস আনস্টিচড। রেডিমেড থাকলে প্রোডাক্টের বিবরণে সাইজ দেওয়া থাকে।', ['সাইজ', 'পণ্য']],
            ['সাইজ না মিললে বদলানো যাবে?', 'হ্যাঁ, ৩ দিনের মধ্যে একবার সাইজ বদলানো যায়। শুধু ডেলিভারি চার্জ দিতে হবে।', ['সাইজ', 'রিটার্ন']],
            ['পেমেন্ট কীভাবে করব?', 'ক্যাশ অন ডেলিভারি (COD) — পণ্য হাতে পেয়ে টাকা দিন। চাইলে bKash-এও অগ্রিম দিতে পারেন।', ['পেমেন্ট']],
            ['bKash নম্বর কত?', 'bKash মার্চেন্ট নম্বর: 01700-000000 (Payment অপশন)। রেফারেন্সে অর্ডার নম্বর লিখুন।', ['পেমেন্ট', 'bKash']],
            ['অগ্রিম টাকা দিতে হবে?', 'ঢাকার ভেতরে অগ্রিম লাগে না। ঢাকার বাইরে শুধু ডেলিভারি চার্জ bKash-এ অগ্রিম দিতে হয়।', ['পেমেন্ট']],
            ['অর্ডার কীভাবে করব?', 'পছন্দের পণ্যের নাম/ছবি, সাইজ, আপনার নাম, ফোন নম্বর ও পূর্ণ ঠিকানা ইনবক্সে দিন — আমরা অর্ডার কনফার্ম করে দেব।', ['অর্ডার']],
            ['শোরুম আছে?', 'আমাদের কোনো শোরুম নেই, শুধু অনলাইনে বিক্রি করি। সকাল ১০টা থেকে রাত ১০টা পর্যন্ত ইনবক্সে উত্তর দিই।', ['সাধারণ']],
        ];

        foreach ($qa as [$question, $answer, $tags]) {
            $item = KnowledgeItem::query()->updateOrCreate(['question' => $question], [
                'answer' => $answer,
                'tags' => $tags,
                'is_active' => true,
                'embedding_status' => EmbeddingStatus::Ready,
                'created_by' => $owner?->id,
            ]);
            $content = "প্রশ্ন / Question: {$question}\nউত্তর / Answer: {$answer}\nTags: ".implode(', ', $tags);
            KnowledgeChunk::query()->updateOrCreate(['item_id' => $item->id, 'chunk_index' => 0], [
                'source_type' => KnowledgeSourceType::Item,
                'content' => $content,
                'token_count' => TextChunker::estimateTokens($content),
                'embedding' => self::fakeEmbedding($content),
                'embedding_model' => self::FAKE_MODEL,
                'metadata' => ['tags' => $tags],
            ]);
        }
    }

    private function document(Workspace $ws, ?User $owner): void
    {
        $title = 'রিটার্ন ও এক্সচেঞ্জ পলিসি';
        $text = <<<'TXT'
        রিটার্ন ও এক্সচেঞ্জ পলিসি — Demo Fashion BD

        ১. পণ্য হাতে পাওয়ার ৩ দিনের মধ্যে রিটার্ন বা এক্সচেঞ্জের অনুরোধ করতে হবে। ট্যাগ, প্যাকেট ও ইনভয়েস অক্ষত থাকতে হবে।

        ২. ব্যবহৃত, ধোয়া বা অল্টার করা পণ্য ফেরত নেওয়া হয় না। অফার বা ক্লিয়ারেন্স সেলের পণ্য শুধু এক্সচেঞ্জ করা যায়।

        ৩. ভুল সাইজ, ভুল রং বা ড্যামেজ পণ্য পেলে ২৪ ঘণ্টার মধ্যে ছবিসহ জানান — আমরা নিজ খরচে বদলে দেব।

        ৪. কাস্টমারের পছন্দ পরিবর্তনের কারণে রিটার্ন হলে ডেলিভারি চার্জ ফেরত দেওয়া হয় না এবং ফেরত পাঠানোর খরচ কাস্টমার বহন করবেন।

        ৫. রিফান্ড: রিটার্ন পণ্য আমাদের গুদামে পৌঁছানোর পর ৩-৫ কর্মদিবসের মধ্যে bKash বা ব্যাংকে টাকা ফেরত দেওয়া হয়। ক্যাশ অন ডেলিভারির অর্ডারের রিফান্ডও bKash-এ হয়।

        ৬. এক্সচেঞ্জ একবারই করা যায়। নতুন পণ্যের দাম বেশি হলে পার্থক্য দিতে হবে, কম হলে বাকি টাকা ক্রেডিট হিসেবে থাকবে।

        যোগাযোগ: ইনবক্সে "agent" লিখুন অথবা সকাল ১০টা থেকে রাত ১০টার মধ্যে কল করুন।
        TXT;

        $disk = (string) config('ai-engine.knowledge.disk', 'local');
        $key = "knowledge/{$ws->id}/seed-return-policy.txt";
        try {
            Storage::disk($disk)->put($key, $text);
        } catch (\Throwable) {
            // storage unavailable: the chunks below are still searchable
        }

        $asset = MediaAsset::query()->updateOrCreate(['storage_key' => $key], [
            'kind' => MediaKind::File,
            'purpose' => 'knowledge_document',
            'disk' => $disk,
            'bucket' => (string) (config("filesystems.disks.{$disk}.bucket") ?? $disk),
            'file_name' => 'return-policy.txt',
            'mime_type' => 'text/plain',
            'size_bytes' => strlen($text),
            'status' => MediaStatus::Ready,
            'created_by' => $owner?->id,
        ]);

        $chunks = TextChunker::chunk($text, 420, 60);
        $doc = KnowledgeDocument::query()->updateOrCreate(['title' => $title], [
            'media_asset_id' => $asset->id,
            'file_name' => 'return-policy.txt',
            'mime_type' => 'text/plain',
            'size_bytes' => strlen($text),
            'page_count' => 1,
            'chunk_count' => count($chunks),
            'status' => KnowledgeDocStatus::Ready,
            'error' => null,
            'created_by' => $owner?->id,
        ]);

        DB::transaction(function () use ($doc, $chunks, $title): void {
            KnowledgeChunk::query()->where('document_id', $doc->id)->delete();
            foreach ($chunks as $i => $content) {
                KnowledgeChunk::query()->create([
                    'source_type' => KnowledgeSourceType::Document,
                    'document_id' => $doc->id,
                    'chunk_index' => $i,
                    'content' => $content,
                    'token_count' => TextChunker::estimateTokens($content),
                    'embedding' => self::fakeEmbedding($content),
                    'embedding_model' => self::FAKE_MODEL,
                    'metadata' => ['title' => $title],
                ]);
            }
        });
    }

    private function playbooks(): void
    {
        $welcome = PlaybookConfig::normalize(PlaybookKey::Welcome, [
            'message' => 'আসসালামু আলাইকুম! Demo Fashion BD-তে স্বাগতম 🌸 নিচের বাটন থেকে বাছুন বা সরাসরি প্রশ্ন লিখুন।',
            'quick_replies' => [
                ['title' => 'নতুন কালেকশন', 'payload' => 'নতুন কালেকশন দেখতে চাই'],
                ['title' => 'ডেলিভারি চার্জ', 'payload' => 'ডেলিভারি চার্জ কত?'],
                ['title' => 'অর্ডার করব', 'payload' => 'অর্ডার করতে চাই'],
            ],
            'channels' => ['messenger', 'instagram', 'whatsapp'],
            'ai_continues' => true,
        ]);
        $comment = PlaybookConfig::normalize(PlaybookKey::CommentReplyDm, [
            'trigger' => 'keywords',
            'keywords' => ['dam', 'price', 'দাম', 'koto', 'কত'],
            'post_scope' => ['type' => 'all', 'post_ids' => []],
            'public_replies' => ['ধন্যবাদ! ইনবক্সে বিস্তারিত পাঠিয়েছি 📩', 'Thank you! Inbox e details dilam 📩'],
            'ai_public_reply' => false,
            'private_message' => 'আসসালামু আলাইকুম! কমেন্টের জন্য ধন্যবাদ। কোন পণ্যটি সম্পর্কে জানতে চান? ছবি বা নাম দিলে দাম ও স্টক জানিয়ে দেব।',
            'ai_private_reply' => true,
            'hide_comment' => false,
            'channels' => ['fb_comments', 'instagram'],
        ]);

        foreach ([[PlaybookKey::Welcome, $welcome], [PlaybookKey::CommentReplyDm, $comment]] as [$key, $config]) {
            Playbook::query()->updateOrCreate(['key' => $key->value], ['enabled' => false, 'config' => $config]);
        }
    }

    private function usage(Workspace $ws): void
    {
        // Seed rows carry error = 'seed' as an idempotency marker (not shown anywhere); skip when already seeded.
        if (AiUsageEvent::query()->forWorkspace($ws)->where('error', self::USAGE_MARKER)->exists()) {
            return;
        }

        $providers = [
            ['openai', 'gpt-6.2-sol', 0.45],
            ['anthropic', 'claude-sonnet-5-5', 0.25],
            ['gemini', 'gemini-4-hydrogen', 0.2],
            ['xai', 'grok-4.7', 0.1],
        ];
        $rows = [];
        mt_srand(20261211);
        for ($day = 29; $day >= 0; $day--) {
            $perDay = 8 + mt_rand(0, 10);
            for ($i = 0; $i < $perDay; $i++) {
                $r = mt_rand() / mt_getrandmax();
                $acc = 0.0;
                $pick = $providers[0];
                foreach ($providers as $p) {
                    $acc += $p[2];
                    if ($r <= $acc) {
                        $pick = $p;
                        break;
                    }
                }
                $in = 1200 + mt_rand(0, 2200);
                $out = 80 + mt_rand(0, 220);
                $success = mt_rand(1, 100) > 2;
                $rows[] = [
                    'id' => (string) Str::uuid7(),
                    'workspace_id' => $ws->id,
                    'purpose' => 'reply',
                    'operation' => 'structured',
                    'provider' => $pick[0],
                    'model' => $pick[1],
                    'input_tokens' => $in,
                    'output_tokens' => $out,
                    'cached_input_tokens' => 0,
                    'audio_seconds' => 0,
                    'cost_usd_micros' => (int) round(($in * 0.25 + $out * 2.0)),
                    'latency_ms' => 900 + mt_rand(0, 2500),
                    'success' => $success,
                    'error' => self::USAGE_MARKER,
                    'is_reply' => $success,
                    'created_at' => now()->subDays($day)->subMinutes(mt_rand(0, 900)),
                ];
            }
        }
        foreach (array_chunk($rows, 200) as $chunk) {
            DB::table('ai_usage_events')->insert($chunk);
        }
    }

    /**
     * Deterministic unit-length pseudo-embedding (seed data only — real embeddings come from EmbedKnowledgeItem /
     * ProcessKnowledgeDocument). Tagged with embedding_model "seed-fake-embedding" so vector search ignores it
     * until the knowledge base is re-embedded with a real model.
     *
     * @return list<float>
     */
    public static function fakeEmbedding(string $text): array
    {
        $dims = (int) config('ai-models.embeddings.dimensions', 1536);
        $seed = crc32($text);
        $v = [];
        $sum = 0.0;
        for ($i = 0; $i < $dims; $i++) {
            $seed = ($seed * 1103515245 + 12345) & 0x7FFFFFFF;
            $x = ($seed / 0x7FFFFFFF) - 0.5;
            $v[] = $x;
            $sum += $x * $x;
        }
        $norm = sqrt($sum) ?: 1.0;

        return array_map(fn (float $x): float => round($x / $norm, 6), $v);
    }
}
