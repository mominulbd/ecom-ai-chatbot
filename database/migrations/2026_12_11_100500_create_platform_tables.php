<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Platform tables (no tenant scope): feature flags (+ per-workspace overrides) and video tutorials.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('feature_flags', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->string('key')->unique();
            $table->text('description')->default('');
            $table->boolean('enabled')->default(false);
            $table->integer('rollout_percent')->default(100);
            $table->boolean('is_kill_switch')->default(false);
            $table->foreignUuid('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampsTz();
        });

        Schema::create('feature_flag_overrides', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('feature_flag_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->boolean('enabled');
            $table->text('reason')->nullable();
            $table->foreignUuid('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampsTz();

            $table->unique(['feature_flag_id', 'workspace_id']);
            $table->index('workspace_id');
        });

        Schema::create('tutorials', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->string('slug')->unique();
            $table->string('title_bn');
            $table->string('title_en');
            $table->text('description_bn')->default('');
            $table->text('description_en')->default('');
            $table->string('category', 64);
            $table->string('video_provider', 16)->default('youtube'); // VideoProvider
            $table->text('video_url');
            $table->text('thumbnail_url')->nullable();
            $table->integer('duration_sec');
            $table->integer('position')->default(0);
            $table->string('placement_key')->nullable();
            $table->string('status', 16)->default('draft'); // TutorialStatus
            $table->timestampTz('is_new_until')->nullable();
            $table->timestampsTz();

            $table->index(['status', 'category', 'position']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('tutorials');
        Schema::dropIfExists('feature_flag_overrides');
        Schema::dropIfExists('feature_flags');
    }
};
