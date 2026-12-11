<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Tenancy core: extensions, workspaces, memberships (workspace_user), invitations, platform admins,
 * impersonation sessions, audit logs, per-workspace sequences and mobile devices.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::statement('CREATE EXTENSION IF NOT EXISTS vector');
        DB::statement('CREATE EXTENSION IF NOT EXISTS pg_trgm');

        Schema::create('workspaces', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->string('name');
            $table->string('slug')->unique();
            $table->string('logo_url')->nullable();
            $table->string('business_type')->nullable();
            $table->string('phone', 20)->nullable();
            $table->string('timezone', 64)->default('Asia/Dhaka');
            $table->string('default_locale', 5)->default('bn');
            $table->string('status', 16)->default('active'); // WorkspaceStatus
            $table->text('suspended_reason')->nullable();
            $table->string('plan', 32)->default('pilot');
            $table->jsonb('settings')->default('{}');
            $table->foreignUuid('owner_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('last_active_at')->nullable();
            $table->timestampTz('onboarded_at')->nullable();
            $table->timestampsTz();
            $table->softDeletesTz();
        });

        Schema::table('users', function (Blueprint $table): void {
            $table->foreign('current_workspace_id')->references('id')->on('workspaces')->nullOnDelete();
        });

        Schema::create('workspace_user', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('user_id')->constrained()->cascadeOnDelete();
            $table->string('role', 16)->default('agent'); // MemberRole
            $table->string('availability', 16)->default('offline'); // Availability
            $table->timestampTz('last_active_at')->nullable();
            $table->timestampsTz();

            $table->unique(['workspace_id', 'user_id']);
            $table->index('user_id');
        });

        Schema::create('invitations', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->string('email');
            $table->string('role', 16)->default('agent');
            $table->string('token', 64)->unique(); // sha256 of the emailed token
            $table->string('status', 16)->default('pending'); // InvitationStatus
            $table->timestampTz('expires_at');
            $table->timestampTz('accepted_at')->nullable();
            $table->foreignUuid('inviter_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampsTz();

            $table->index(['workspace_id', 'status']);
            $table->index('email');
        });

        Schema::create('platform_admins', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('user_id')->unique()->constrained()->cascadeOnDelete();
            $table->string('role', 32)->default('support'); // PlatformRole
            $table->foreignUuid('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampsTz();
        });

        Schema::create('impersonation_sessions', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('admin_user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->string('mode', 16)->default('read_only'); // ImpersonationMode
            $table->text('reason');
            $table->string('ticket_ref')->nullable();
            $table->timestampTz('started_at')->useCurrent();
            $table->timestampTz('expires_at');
            $table->timestampTz('ended_at')->nullable();
            $table->timestampTz('created_at')->useCurrent();

            $table->index(['workspace_id', 'started_at']);
        });
        DB::statement('CREATE INDEX impersonation_admin_active_idx ON impersonation_sessions (admin_user_id, expires_at) WHERE ended_at IS NULL');

        Schema::create('audit_logs', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            // null = platform-level action (admin console)
            $table->foreignUuid('workspace_id')->nullable()->constrained()->cascadeOnDelete();
            $table->string('actor_type', 16); // ActorType
            $table->foreignUuid('actor_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignUuid('impersonation_id')->nullable()->constrained('impersonation_sessions')->nullOnDelete();
            $table->string('action'); // dot.case: channel.connected, member.role_changed ...
            $table->string('target_type')->nullable();
            $table->string('target_id')->nullable();
            $table->text('reason')->nullable();
            $table->jsonb('diff')->nullable(); // redacted before/after + meta
            $table->string('ip', 45)->nullable();
            $table->text('user_agent')->nullable();
            $table->string('request_id')->nullable();
            $table->timestampTz('created_at')->useCurrent();

            $table->index('action');
        });
        DB::statement('CREATE INDEX audit_ws_created_idx ON audit_logs (workspace_id, created_at DESC)');
        DB::statement('CREATE INDEX audit_actor_idx ON audit_logs (actor_user_id, created_at DESC)');

        Schema::create('workspace_sequences', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->string('name', 64);
            $table->bigInteger('value')->default(0);

            $table->unique(['workspace_id', 'name']);
        });

        Schema::create('devices', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('user_id')->constrained()->cascadeOnDelete();
            $table->string('platform', 16); // DevicePlatform: ios | android | web
            $table->text('push_token');
            $table->string('push_token_hash', 64); // sha256(push_token), for uniqueness on long FCM/APNs tokens
            $table->string('name')->nullable();
            $table->string('app_version', 32)->nullable();
            $table->string('locale', 5)->nullable();
            $table->timestampTz('last_seen_at')->nullable();
            $table->timestampsTz();

            $table->unique('push_token_hash');
            $table->index('user_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('devices');
        Schema::dropIfExists('workspace_sequences');
        Schema::dropIfExists('audit_logs');
        Schema::dropIfExists('impersonation_sessions');
        Schema::dropIfExists('platform_admins');
        Schema::dropIfExists('invitations');
        Schema::dropIfExists('workspace_user');
        Schema::table('users', fn (Blueprint $table) => $table->dropForeign(['current_workspace_id']));
        Schema::dropIfExists('workspaces');
    }
};
