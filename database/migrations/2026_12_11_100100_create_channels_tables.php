<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Connected channels (legacy `channel_connections`), WhatsApp templates, raw webhook store and
 * Meta data-deletion requests.
 *
 * channels.external_id per type:
 * - messenger / fb_comments: Page id
 * - instagram: IG professional account id (external_parent_id = linked Page id if any)
 * - whatsapp: phone_number_id (external_parent_id = WABA id)
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('channels', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->string('type', 16); // ChannelType
            $table->string('status', 16)->default('active'); // ChannelStatus
            $table->string('name');
            $table->string('external_id');
            $table->string('external_parent_id')->nullable();
            $table->string('username')->nullable();
            $table->text('picture_url')->nullable();
            $table->text('access_token')->nullable(); // encrypted cast
            $table->timestampTz('token_expires_at')->nullable();
            $table->jsonb('scopes')->default('[]');
            $table->boolean('ai_enabled')->default(true);
            $table->boolean('webhook_subscribed')->default(false);
            $table->jsonb('health')->nullable();
            $table->timestampTz('last_event_at')->nullable();
            $table->text('last_error')->nullable();
            $table->timestampTz('last_error_at')->nullable();
            $table->jsonb('settings')->default('{}');
            $table->foreignUuid('connected_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('connected_at')->useCurrent();
            $table->timestampTz('disconnected_at')->nullable();
            $table->timestampsTz();

            $table->index(['workspace_id', 'type']);
            $table->index('external_id');
        });
        // An external account can be live in only one workspace at a time.
        DB::statement('CREATE UNIQUE INDEX channels_external_live_uq ON channels (type, external_id) WHERE disconnected_at IS NULL');

        Schema::create('whatsapp_templates', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('channel_id')->constrained()->cascadeOnDelete();
            $table->string('waba_id');
            $table->string('meta_template_id');
            $table->string('name');
            $table->string('language', 16);
            $table->string('category', 32); // WaTemplateCategory
            $table->string('status', 32)->default('PENDING'); // WaTemplateStatus
            $table->text('rejected_reason')->nullable();
            $table->string('quality_rating', 16)->default('UNKNOWN'); // GREEN | YELLOW | RED | UNKNOWN
            $table->jsonb('components');
            $table->foreignUuid('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('status_updated_at')->nullable();
            $table->timestampTz('last_synced_at')->nullable();
            $table->timestampsTz();

            $table->unique(['channel_id', 'name', 'language']);
            $table->index(['workspace_id', 'channel_id', 'status']);
            $table->index('meta_template_id');
        });

        // Platform table: the workspace is resolved after ingest, so no tenant scope.
        Schema::create('webhook_events', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->string('provider', 32); // WebhookProvider
            $table->string('object')->nullable();
            $table->string('dedupe_key', 128)->unique();
            $table->boolean('signature_ok');
            $table->jsonb('body');
            $table->string('status', 16)->default('received'); // WebhookStatus
            $table->integer('attempts')->default(0);
            $table->text('error')->nullable();
            $table->foreignUuid('workspace_id')->nullable()->constrained()->nullOnDelete();
            $table->timestampTz('received_at')->useCurrent();
            $table->timestampTz('last_attempt_at')->nullable();
            $table->timestampTz('processed_at')->nullable();

            $table->index(['status', 'received_at']);
        });
        DB::statement('CREATE INDEX webhook_events_received_brin ON webhook_events USING brin (received_at)');

        Schema::create('data_deletion_requests', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->string('source', 32); // DataDeletionSource
            $table->string('provider_user_id')->nullable();
            $table->foreignUuid('workspace_id')->nullable()->constrained()->nullOnDelete();
            $table->string('confirmation_code', 64)->unique();
            $table->string('status', 16)->default('received'); // DataDeletionStatus
            $table->jsonb('payload')->nullable();
            $table->text('error')->nullable();
            $table->timestampTz('created_at')->useCurrent();
            $table->timestampTz('completed_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('data_deletion_requests');
        Schema::dropIfExists('webhook_events');
        Schema::dropIfExists('whatsapp_templates');
        Schema::dropIfExists('channels');
    }
};
