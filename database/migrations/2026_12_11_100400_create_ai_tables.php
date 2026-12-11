<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * AI: knowledge base (+ pgvector chunks), per-workspace AI settings, playbooks, usage metering and prices.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('knowledge_items', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->text('question');
            $table->text('answer');
            $table->jsonb('tags')->default('[]');
            $table->boolean('is_active')->default(true);
            $table->string('embedding_status', 16)->default('pending'); // EmbeddingStatus
            $table->foreignUuid('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampsTz();
        });
        DB::statement('CREATE INDEX kitems_ws_idx ON knowledge_items (workspace_id, updated_at DESC)');
        DB::statement('CREATE INDEX kitems_question_trgm_idx ON knowledge_items USING gin (question gin_trgm_ops)');

        Schema::create('knowledge_documents', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->string('title');
            $table->foreignUuid('media_asset_id')->nullable()->constrained()->nullOnDelete();
            $table->string('file_name');
            $table->string('mime_type');
            $table->bigInteger('size_bytes')->default(0);
            $table->integer('page_count')->nullable();
            $table->integer('chunk_count')->default(0);
            $table->string('status', 16)->default('uploaded'); // KnowledgeDocStatus
            $table->text('error')->nullable();
            $table->foreignUuid('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampsTz();
        });
        DB::statement('CREATE INDEX kdocs_ws_idx ON knowledge_documents (workspace_id, created_at DESC)');

        // RAG chunks for Q&A items (1 chunk per item) and documents.
        Schema::create('knowledge_chunks', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->string('source_type', 16); // KnowledgeSourceType
            $table->foreignUuid('item_id')->nullable()->constrained('knowledge_items')->cascadeOnDelete();
            $table->foreignUuid('document_id')->nullable()->constrained('knowledge_documents')->cascadeOnDelete();
            $table->integer('chunk_index')->default(0);
            $table->text('content');
            $table->integer('token_count')->nullable();
            $table->string('embedding_model')->nullable();
            $table->jsonb('metadata')->default('{}');
            $table->timestampTz('created_at')->useCurrent();

            $table->index('workspace_id');
            $table->index('item_id');
            $table->index(['document_id', 'chunk_index']);
        });
        DB::statement('ALTER TABLE knowledge_chunks ADD COLUMN embedding vector(1536)');
        DB::statement('CREATE INDEX kchunks_embedding_hnsw ON knowledge_chunks USING hnsw (embedding vector_cosine_ops)');
        DB::statement('CREATE INDEX kchunks_content_trgm_idx ON knowledge_chunks USING gin (content gin_trgm_ops)');

        // One row per workspace: persona, guardrails and provider/model selection.
        Schema::create('ai_settings', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->unique()->constrained()->cascadeOnDelete();
            $table->boolean('enabled')->default(true);
            $table->string('provider', 16)->nullable(); // AiProvider; null = platform default order
            $table->string('model_tier', 16)->default('standard'); // ModelTier: small | standard | pro
            $table->string('business_name');
            $table->string('business_type')->nullable();
            $table->text('business_description')->nullable();
            $table->string('tone', 16)->default('friendly'); // AiTone
            $table->string('honorific', 8)->default('apni'); // Honorific
            $table->string('reply_language', 16)->default('auto'); // ReplyLanguage
            $table->text('custom_instructions')->nullable();
            $table->text('disclosure_text');
            $table->jsonb('guardrails')->default('{}');
            $table->boolean('voice_notes_enabled')->default(true);
            $table->jsonb('channels')->default('{"messenger":true,"instagram":true,"whatsapp":true}');
            $table->boolean('comments_enabled')->default(true);
            $table->foreignUuid('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampsTz();
        });

        Schema::create('playbooks', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->string('key', 32); // PlaybookKey
            $table->boolean('enabled')->default(false);
            $table->jsonb('config')->default('{}');
            $table->timestampsTz();

            $table->unique(['workspace_id', 'key']);
        });

        // Dedupe + stats for playbook executions (welcome once per contact identity; one run per comment).
        Schema::create('playbook_runs', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->string('playbook_key', 32);
            $table->string('dedupe_key');
            $table->string('status', 16)->default('pending');
            $table->foreignUuid('conversation_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignUuid('comment_id')->nullable()->constrained()->nullOnDelete();
            $table->text('error')->nullable();
            $table->timestampTz('created_at')->useCurrent();
            $table->timestampTz('finished_at')->nullable();

            $table->unique(['workspace_id', 'dedupe_key']);
        });
        DB::statement('CREATE INDEX playbook_runs_ws_idx ON playbook_runs (workspace_id, playbook_key, created_at DESC)');

        // One row per LLM / embedding / STT call (legacy `llm_usage`). Cost in micro-USD (1 USD = 1,000,000).
        Schema::create('ai_usage_events', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->nullable()->constrained()->cascadeOnDelete();
            $table->uuid('conversation_id')->nullable();
            $table->uuid('message_id')->nullable();
            $table->string('purpose', 32); // reply | classify | summarize | embed | transcribe | verify | test_lab | comment
            $table->string('operation', 16)->default('text'); // text | structured | embed | transcribe
            $table->string('provider', 16);
            $table->string('model');
            $table->integer('input_tokens')->default(0);
            $table->integer('output_tokens')->default(0);
            $table->integer('cached_input_tokens')->default(0);
            $table->integer('audio_seconds')->default(0);
            $table->bigInteger('cost_usd_micros')->default(0);
            $table->integer('latency_ms')->nullable();
            $table->boolean('success')->default(true);
            $table->text('error')->nullable();
            $table->boolean('is_reply')->default(false); // counts as a customer-facing AI reply (metering unit)
            $table->timestampTz('created_at')->useCurrent();
        });
        DB::statement('CREATE INDEX ai_usage_ws_created_idx ON ai_usage_events (workspace_id, created_at DESC)');
        DB::statement('CREATE INDEX ai_usage_created_brin ON ai_usage_events USING brin (created_at)');

        // Versioned price table (per 1M tokens, micro-USD). Overrides config/ai-models.php prices.
        Schema::create('model_prices', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->string('provider', 16);
            $table->string('model');
            $table->bigInteger('input_per_mtok_usd_micros');
            $table->bigInteger('output_per_mtok_usd_micros');
            $table->bigInteger('cached_input_per_mtok_usd_micros')->nullable();
            $table->bigInteger('per_audio_minute_usd_micros')->nullable();
            $table->timestampTz('effective_from')->useCurrent();
            $table->timestampTz('effective_to')->nullable();
            $table->timestampsTz();
        });
        DB::statement('CREATE INDEX model_prices_lookup_idx ON model_prices (provider, model, effective_from DESC)');

        // Daily counters per workspace (Asia/Dhaka day): ai_replies, messages_in, messages_out, llm_cost_usd_micros.
        Schema::create('usage_counters', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->date('day');
            $table->string('metric', 32);
            $table->bigInteger('value')->default(0);
            $table->timestampTz('updated_at')->useCurrent();

            $table->unique(['workspace_id', 'day', 'metric']);
            $table->index('day');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('usage_counters');
        Schema::dropIfExists('model_prices');
        Schema::dropIfExists('ai_usage_events');
        Schema::dropIfExists('playbook_runs');
        Schema::dropIfExists('playbooks');
        Schema::dropIfExists('ai_settings');
        Schema::dropIfExists('knowledge_chunks');
        Schema::dropIfExists('knowledge_documents');
        Schema::dropIfExists('knowledge_items');
    }
};
