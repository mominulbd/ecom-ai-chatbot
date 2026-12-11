<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Analytics (Figma 12). Additive.
 *
 * - analytics_daily_metrics: daily rollups per workspace / workspace-local day (Asia/Dhaka) / channel / metric,
 *   written by `php artisan analytics:rollup`. A row with metric "_rolled" (channel "all") marks a day as complete;
 *   days without it are computed live from the source tables.
 * - analytics_csat_ratings: customer satisfaction answers (1-5) per conversation, optionally attributed to the agent
 *   who handled it (null user = the AI handled it).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('analytics_daily_metrics', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->date('day'); // workspace-local calendar day
            $table->string('channel', 24)->default('all'); // messenger | instagram | whatsapp | fb_comments | tiktok | all
            $table->string('metric', 40);
            $table->bigInteger('value')->default(0);
            $table->timestampTz('updated_at')->useCurrent();

            $table->unique(['workspace_id', 'day', 'channel', 'metric']);
            $table->index(['workspace_id', 'metric', 'day']);
        });

        Schema::create('analytics_csat_ratings', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('conversation_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('user_id')->nullable()->constrained('users')->nullOnDelete(); // agent, null = AI
            $table->smallInteger('rating'); // 1..5
            $table->text('comment')->nullable();
            $table->timestampTz('created_at')->useCurrent();

            $table->unique('conversation_id');
            $table->index(['workspace_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('analytics_csat_ratings');
        Schema::dropIfExists('analytics_daily_metrics');
    }
};
