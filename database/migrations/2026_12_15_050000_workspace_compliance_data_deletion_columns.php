<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Admin console · Compliance (spec §6.3 #21): the data-deletion log keeps the resolved channel, what was
 * deleted, a processing timeline, re-run attempts and a manual resolution (reason + admin).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('data_deletion_requests', function (Blueprint $table): void {
            $table->foreignUuid('channel_id')->nullable()->after('workspace_id')->constrained('channels')->nullOnDelete();
            $table->jsonb('deleted')->nullable();   // {channels: int, identities: int}
            $table->jsonb('timeline')->nullable();  // list<{at, event, note?, actor?}>
            $table->unsignedInteger('attempts')->default(1);
            $table->timestampTz('resolved_at')->nullable();
            $table->foreignUuid('resolved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->text('resolution_reason')->nullable();

            $table->index(['status', 'created_at']);
            $table->index(['source', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::table('data_deletion_requests', function (Blueprint $table): void {
            $table->dropIndex(['status', 'created_at']);
            $table->dropIndex(['source', 'created_at']);
            $table->dropConstrainedForeignId('channel_id');
            $table->dropConstrainedForeignId('resolved_by');
            $table->dropColumn(['deleted', 'timeline', 'attempts', 'resolved_at', 'resolution_reason']);
        });
    }
};
