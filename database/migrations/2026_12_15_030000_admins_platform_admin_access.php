<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Admin users & roles (admin console §6.3 #23): deactivation on platform_admins + emailed admin invitations.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('platform_admins', function (Blueprint $table): void {
            $table->timestampTz('deactivated_at')->nullable();
            $table->text('deactivated_reason')->nullable();
            $table->foreignUuid('deactivated_by')->nullable()->constrained('users')->nullOnDelete();
        });

        Schema::create('platform_admin_invitations', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->string('email');
            $table->string('role', 32); // PlatformRole
            $table->string('token', 64)->unique(); // sha256 of the emailed token
            $table->string('status', 16)->default('pending'); // pending | accepted | canceled
            $table->text('reason')->nullable();
            $table->foreignUuid('invited_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignUuid('accepted_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('expires_at');
            $table->timestampTz('accepted_at')->nullable();
            $table->timestampTz('last_sent_at')->nullable();
            $table->timestampsTz();

            $table->index(['status', 'email']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('platform_admin_invitations');

        Schema::table('platform_admins', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('deactivated_by');
            $table->dropColumn(['deactivated_at', 'deactivated_reason']);
        });
    }
};
