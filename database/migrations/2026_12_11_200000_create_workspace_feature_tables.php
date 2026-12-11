<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Workspace feature (additive): Laravel database notifications (scoped to a workspace), per-user tutorial
 * progress, and per-member notification preferences.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('notifications', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->string('type');
            $table->uuidMorphs('notifiable');
            // The workspace the notification belongs to (null = account-level). Filled from data.workspace_id.
            $table->foreignUuid('workspace_id')->nullable()->constrained()->cascadeOnDelete();
            $table->jsonb('data');
            $table->timestampTz('read_at')->nullable();
            $table->timestampsTz();

            $table->index(['workspace_id', 'notifiable_id', 'created_at']);
        });

        Schema::create('tutorial_progress', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('user_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('tutorial_id')->constrained()->cascadeOnDelete();
            $table->integer('position_sec')->default(0);
            $table->timestampTz('completed_at')->nullable();
            $table->timestampsTz();

            $table->unique(['user_id', 'tutorial_id']);
        });

        Schema::table('workspace_user', function (Blueprint $table): void {
            $table->jsonb('notification_preferences')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('workspace_user', fn (Blueprint $table) => $table->dropColumn('notification_preferences'));
        Schema::dropIfExists('tutorial_progress');
        Schema::dropIfExists('notifications');
    }
};
