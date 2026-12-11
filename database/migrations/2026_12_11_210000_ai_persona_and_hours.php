<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * AI feature (additive): persona name/avatar/greeting, disclosure switch, behaviour rules and working hours.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('ai_settings', function (Blueprint $table): void {
            $table->string('assistant_name', 60)->nullable()->after('business_name');
            $table->string('avatar_path')->nullable()->after('assistant_name');
            $table->text('greeting')->nullable()->after('custom_instructions');
            $table->boolean('disclosure_enabled')->default(true)->after('disclosure_text');
            // [{id, when, then, enabled}] plain-language "যখন … তখন …" rules.
            $table->jsonb('rules')->default('[]')->after('greeting');
            // {enabled, days: {sat: {open, start, end}, ...}, away_mode: ai_continues|away_message, away_message}
            $table->jsonb('working_hours')->default('{}')->after('rules');
        });
    }

    public function down(): void
    {
        Schema::table('ai_settings', function (Blueprint $table): void {
            $table->dropColumn(['assistant_name', 'avatar_path', 'greeting', 'disclosure_enabled', 'rules', 'working_hours']);
        });
    }
};
