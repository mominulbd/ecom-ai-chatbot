<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Admin console · Eval sets & model runs (plan §6.3 #15, decision D10). Platform tables (no tenant scope):
 * golden Bangla/Banglish/English conversations, model runs against them and per-case results.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('eval_sets', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->string('name');
            $table->string('slug')->unique();
            $table->text('description')->default('');
            // Share of cases per input language, e.g. {"bn": 40, "banglish": 44, "en": 16} (percent, recomputed on import).
            $table->jsonb('language_mix')->default('{}');
            $table->foreignUuid('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampsTz();
        });

        Schema::create('eval_cases', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('eval_set_id')->constrained()->cascadeOnDelete();
            $table->string('title');
            $table->string('language', 16)->default('bn'); // bn | banglish | en | mixed (input language)
            // Conversation, oldest first: [{"role": "customer"|"assistant", "text": "..."}]; ends with a customer turn.
            $table->jsonb('messages');
            // Grounding the model gets instead of live tool calls: {"shop": "...", "facts": ["..."], "knowledge": ["..."]}.
            $table->jsonb('context')->default('{}');
            $table->jsonb('must_include')->default('[]');
            $table->jsonb('must_not_include')->default('[]');
            $table->string('expected_language', 16)->nullable(); // bn | banglish | en
            $table->boolean('should_handoff')->nullable();
            $table->jsonb('tags')->default('[]');
            $table->integer('position')->default(0);
            $table->timestampsTz();

            $table->index(['eval_set_id', 'position']);
        });

        Schema::create('eval_runs', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('eval_set_id')->constrained()->cascadeOnDelete();
            $table->uuid('batch_id')->nullable(); // runs started together (side-by-side comparison)
            $table->string('provider', 16);
            $table->string('model');
            $table->string('prompt_version', 32);
            $table->string('status', 16)->default('queued'); // EvalRunStatus
            $table->boolean('use_judge')->default(true);
            $table->string('judge_provider', 16)->nullable();
            $table->string('judge_model')->nullable();
            $table->boolean('is_baseline')->default(false);
            $table->integer('total_cases')->default(0);
            $table->integer('completed_cases')->default(0);
            $table->integer('passed_cases')->default(0);
            $table->decimal('pass_rate', 5, 2)->nullable();
            $table->decimal('judge_score', 5, 2)->nullable(); // 0..100
            $table->jsonb('scores')->default('{}'); // per-check pass rates: language, must_include, must_not_include, handoff
            $table->bigInteger('cost_usd_micros')->default(0); // model under test
            $table->bigInteger('judge_cost_usd_micros')->default(0);
            $table->bigInteger('input_tokens')->default(0);
            $table->bigInteger('output_tokens')->default(0);
            $table->integer('latency_p50_ms')->nullable();
            $table->integer('latency_p95_ms')->nullable();
            $table->text('error')->nullable();
            $table->foreignUuid('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('started_at')->nullable();
            $table->timestampTz('finished_at')->nullable();
            $table->timestampsTz();

            $table->index(['eval_set_id', 'created_at']);
            $table->index(['status', 'created_at']);
        });

        Schema::create('eval_results', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('eval_run_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('eval_case_id')->constrained()->cascadeOnDelete();
            $table->text('output')->default('');
            $table->boolean('needs_human')->nullable();
            $table->string('detected_language', 16)->nullable();
            $table->boolean('passed')->default(false);
            $table->jsonb('checks')->default('{}'); // rule checks: {language: {...}, must_include: {...}, ...}
            $table->decimal('judge_score', 5, 2)->nullable(); // 0..100
            $table->jsonb('judge_scores')->nullable(); // {facts, language, tone, handoff} 1..5
            $table->text('judge_notes')->nullable();
            $table->integer('input_tokens')->default(0);
            $table->integer('output_tokens')->default(0);
            $table->bigInteger('cost_usd_micros')->default(0);
            $table->bigInteger('judge_cost_usd_micros')->default(0);
            $table->integer('latency_ms')->nullable();
            $table->text('error')->nullable();
            $table->timestampsTz();

            $table->unique(['eval_run_id', 'eval_case_id']);
            $table->index('eval_case_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('eval_results');
        Schema::dropIfExists('eval_runs');
        Schema::dropIfExists('eval_cases');
        Schema::dropIfExists('eval_sets');
    }
};
