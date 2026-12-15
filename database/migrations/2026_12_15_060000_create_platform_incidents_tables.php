<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Admin console · System health (spec §6.3 #20): platform incidents (tenant banner), their timeline,
 * and a per-day health sample rollup written by the scheduler heartbeat (uptime 30 d / 90-day bar).
 * Platform tables: no workspace_id.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('platform_incidents', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->unsignedInteger('number')->unique(); // INC-0142
            $table->string('title', 160);
            $table->text('message_en');
            $table->text('message_bn');
            $table->string('severity', 16); // IncidentSeverity: minor | major | critical
            $table->string('status', 16)->default('active'); // active | resolved
            $table->boolean('show_banner')->default(true);
            $table->timestampTz('started_at')->useCurrent();
            $table->timestampTz('resolved_at')->nullable();
            $table->foreignUuid('declared_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignUuid('resolved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampsTz();
        });
        // At most one active incident at a time.
        DB::statement("CREATE UNIQUE INDEX platform_incidents_one_active_uq ON platform_incidents ((status)) WHERE status = 'active'");

        Schema::create('platform_incident_updates', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('incident_id')->constrained('platform_incidents')->cascadeOnDelete();
            $table->string('kind', 16); // detected | update | banner | resolved
            $table->text('body');
            $table->foreignUuid('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('created_at', 6)->useCurrent(); // microseconds: keeps same-second entries ordered

            $table->index(['incident_id', 'created_at']);
        });

        Schema::create('system_health_daily', function (Blueprint $table): void {
            $table->date('day');
            $table->string('service', 32);
            $table->unsignedInteger('samples')->default(0);
            $table->unsignedInteger('healthy')->default(0);
            $table->unsignedInteger('degraded')->default(0);
            $table->unsignedInteger('broken')->default(0);

            $table->primary(['day', 'service']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('system_health_daily');
        Schema::dropIfExists('platform_incident_updates');
        Schema::dropIfExists('platform_incidents');
    }
};
