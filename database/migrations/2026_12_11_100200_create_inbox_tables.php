<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Inbox / CRM: contacts, per-channel identities, conversations, messages, notes, tags and comments.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('contacts', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->string('display_name');
            $table->text('avatar_url')->nullable();
            $table->string('phone', 20)->nullable(); // E.164 (+8801XXXXXXXXX)
            $table->string('email')->nullable();
            $table->text('address')->nullable();
            $table->string('district')->nullable();
            $table->string('area')->nullable();
            $table->text('notes')->nullable();
            $table->string('locale', 16)->nullable();
            $table->jsonb('profile')->default('{}'); // AI-maintained preferences, sizes ...
            $table->timestampTz('last_seen_at')->nullable();
            $table->timestampsTz();
            $table->softDeletesTz();
        });
        DB::statement('CREATE INDEX contacts_ws_created_idx ON contacts (workspace_id, created_at DESC)');
        DB::statement('CREATE INDEX contacts_ws_phone_idx ON contacts (workspace_id, phone) WHERE phone IS NOT NULL');
        DB::statement('CREATE INDEX contacts_name_trgm_idx ON contacts USING gin (display_name gin_trgm_ops)');

        Schema::create('contact_identities', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('contact_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('channel_id')->constrained()->cascadeOnDelete();
            $table->string('channel_type', 16); // ChannelType
            $table->string('external_user_id'); // PSID / IGSID / wa_id
            $table->string('username')->nullable();
            $table->jsonb('profile')->default('{}');
            $table->timestampTz('last_inbound_at')->nullable();
            $table->timestampsTz();

            $table->unique(['channel_id', 'external_user_id']);
            $table->index('contact_id');
            $table->index('workspace_id');
        });

        Schema::create('conversations', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('contact_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('contact_identity_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('channel_id')->constrained()->cascadeOnDelete();
            $table->string('channel_type', 16); // messenger | instagram | whatsapp (never fb_comments)
            $table->string('status', 16)->default('open'); // ConversationStatus
            $table->string('ai_mode', 16)->default('ai'); // AiMode
            $table->string('ai_paused_reason', 32)->nullable(); // takeover | handoff | echo | channel_disabled | workspace_disabled
            $table->string('handoff_reason')->nullable();
            $table->text('handoff_summary')->nullable();
            $table->timestampTz('handoff_at')->nullable();
            $table->foreignUuid('assignee_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('last_message_at')->nullable();
            $table->text('last_message_preview')->nullable();
            $table->string('last_message_direction', 16)->nullable(); // MessageDirection
            $table->timestampTz('last_customer_message_at')->nullable(); // drives the 24h window
            $table->integer('unread_count')->default(0);
            $table->text('summary')->nullable(); // rolling AI summary
            $table->timestampTz('closed_at')->nullable();
            $table->timestampsTz();

            $table->index('contact_id');
        });
        DB::statement('CREATE INDEX conv_ws_status_last_idx ON conversations (workspace_id, status, last_message_at DESC)');
        DB::statement('CREATE INDEX conv_ws_assignee_idx ON conversations (workspace_id, assignee_user_id, status, last_message_at DESC)');
        DB::statement('CREATE INDEX conv_ws_aimode_idx ON conversations (workspace_id, ai_mode, status)');
        // One non-closed thread per contact identity.
        DB::statement("CREATE UNIQUE INDEX conv_identity_open_uq ON conversations (contact_identity_id) WHERE status <> 'closed'");

        Schema::create('messages', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('conversation_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('channel_id')->constrained()->cascadeOnDelete();
            $table->string('direction', 16); // MessageDirection
            $table->string('sender_type', 16); // SenderType
            $table->foreignUuid('sender_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('origin', 32)->nullable(); // app | page_inbox | wa_business_app | playbook
            $table->jsonb('content'); // MessageContent shape
            $table->text('text')->nullable(); // plain text rendering for search/preview
            $table->string('external_id')->nullable(); // mid / wamid
            $table->string('delivery_status', 16)->default('pending'); // DeliveryStatus
            $table->string('error_code')->nullable();
            $table->text('error_message')->nullable();
            $table->string('client_message_id')->nullable();
            $table->string('idempotency_key')->nullable();
            $table->uuid('reply_to_message_id')->nullable();
            $table->jsonb('ai_meta')->nullable();
            $table->integer('send_attempts')->default(0);
            $table->timestampTz('sent_at')->useCurrent(); // display ordering key
            $table->timestampTz('delivered_at')->nullable();
            $table->timestampTz('read_at')->nullable();
            $table->timestampsTz();

            $table->index('workspace_id');
        });
        DB::statement('CREATE INDEX msg_conv_sent_idx ON messages (conversation_id, sent_at DESC)');
        DB::statement('CREATE UNIQUE INDEX msg_channel_external_uq ON messages (channel_id, external_id) WHERE external_id IS NOT NULL');
        DB::statement('CREATE UNIQUE INDEX msg_ws_idempotency_uq ON messages (workspace_id, idempotency_key) WHERE idempotency_key IS NOT NULL');
        DB::statement("CREATE INDEX msg_ws_failed_idx ON messages (workspace_id, created_at DESC) WHERE delivery_status IN ('failed', 'unknown')");

        Schema::create('notes', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('conversation_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('author_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->text('body');
            $table->timestampsTz();
            $table->softDeletesTz();

            $table->index(['conversation_id', 'created_at']);
            $table->index('workspace_id');
        });

        Schema::create('tags', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->string('name');
            $table->string('color', 16)->default('#4F46E5');
            $table->timestampsTz();

            $table->unique(['workspace_id', 'name']);
        });

        Schema::create('conversation_tag', function (Blueprint $table): void {
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('conversation_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('tag_id')->constrained()->cascadeOnDelete();
            $table->timestampTz('created_at')->useCurrent();

            $table->primary(['conversation_id', 'tag_id']);
            $table->index('tag_id');
            $table->index('workspace_id');
        });

        Schema::create('comments', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('channel_id')->constrained()->cascadeOnDelete();
            $table->string('channel_type', 16); // fb_comments | instagram
            $table->string('post_external_id');
            $table->text('post_permalink')->nullable();
            $table->text('post_preview')->nullable();
            $table->text('post_thumbnail_url')->nullable();
            $table->string('external_id');
            $table->string('parent_external_id')->nullable();
            $table->string('author_external_id');
            $table->string('author_name');
            $table->foreignUuid('contact_id')->nullable()->constrained()->nullOnDelete();
            $table->text('text');
            $table->string('intent', 32)->nullable(); // CommentIntent
            $table->boolean('is_hidden')->default(false);
            $table->boolean('is_own')->default(false); // authored by the page itself
            $table->text('public_reply_text')->nullable();
            $table->string('public_reply_by', 16)->nullable(); // ReplyActor
            $table->string('public_reply_external_id')->nullable();
            $table->timestampTz('public_replied_at')->nullable();
            $table->text('private_reply_text')->nullable();
            $table->string('private_reply_by', 16)->nullable(); // ReplyActor
            $table->timestampTz('private_replied_at')->nullable();
            $table->foreignUuid('private_reply_conversation_id')->nullable()->constrained('conversations')->nullOnDelete();
            $table->text('error')->nullable();
            $table->timestampTz('commented_at');
            $table->timestampsTz();

            $table->unique(['channel_id', 'external_id']);
            $table->index(['workspace_id', 'post_external_id']);
        });
        DB::statement('CREATE INDEX comments_ws_created_idx ON comments (workspace_id, commented_at DESC)');
    }

    public function down(): void
    {
        Schema::dropIfExists('comments');
        Schema::dropIfExists('conversation_tag');
        Schema::dropIfExists('tags');
        Schema::dropIfExists('notes');
        Schema::dropIfExists('messages');
        Schema::dropIfExists('conversations');
        Schema::dropIfExists('contact_identities');
        Schema::dropIfExists('contacts');
    }
};
