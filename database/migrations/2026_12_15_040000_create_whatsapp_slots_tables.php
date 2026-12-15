<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * WhatsApp onboarding slots (admin console §6.3 #11). Meta caps Embedded Signups at 10 (200 after Access
 * Verification) per rolling 7 days.
 *
 *  whatsapp_onboardings: one row per completed Embedded Signup (new number, not a reconnect). Counted over 7 days.
 *  whatsapp_waitlist:    merchants waiting for a slot (paid > pilot > trial), admin reservations (time-boxed).
 *
 * Platform tables (read cross-tenant by the admin console), but every row carries workspace_id.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('whatsapp_onboardings', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('channel_id')->nullable()->constrained('channels')->nullOnDelete();
            $table->foreignUuid('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('phone_number_id', 64)->nullable();
            $table->string('waba_id', 64)->nullable();
            $table->boolean('coexistence')->default(false);
            $table->timestampTz('completed_at');
            $table->timestampsTz();

            $table->index('completed_at');
            $table->index(['workspace_id', 'completed_at']);
        });

        Schema::create('whatsapp_waitlist', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('requested_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('priority', 16); // WaitlistPriority, derived from plan / subscription
            $table->string('priority_override', 16)->nullable(); // admin override (audited, with reason)
            $table->bigInteger('sort_key'); // order inside a priority group (requested_at in ms; swapped by reorder)
            $table->string('status', 16)->default('waiting'); // WaitlistStatus
            $table->timestampTz('requested_at');
            $table->timestampTz('reserved_at')->nullable();
            $table->timestampTz('reserved_until')->nullable();
            $table->foreignUuid('reserved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('notified_at')->nullable();
            $table->timestampTz('onboarded_at')->nullable();
            $table->timestampTz('cancelled_at')->nullable();
            $table->string('note', 500)->nullable();
            $table->timestampsTz();

            $table->index(['workspace_id', 'status']);
            $table->index(['status', 'sort_key']);
        });

        // One open (waiting or reserved) entry per workspace.
        DB::statement("create unique index whatsapp_waitlist_open_unique on whatsapp_waitlist (workspace_id) where status in ('waiting', 'reserved')");
    }

    public function down(): void
    {
        Schema::dropIfExists('whatsapp_waitlist');
        Schema::dropIfExists('whatsapp_onboardings');
    }
};
