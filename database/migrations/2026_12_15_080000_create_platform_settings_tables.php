<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/*
| Admin → Platform settings (docs/01-product-plan-v2.md §6.3 #24). Platform tables: no workspace scope.
| `platform_settings` holds the current value per key (App\Support\Platform\PlatformSetting reads it
| through a forever cache); `platform_setting_changes` is the append-only history (before/after + reason).
*/
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('platform_settings', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->string('key', 100)->unique();
            $table->jsonb('value')->nullable();
            $table->foreignUuid('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampsTz();
        });

        Schema::create('platform_setting_changes', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->string('key', 100);
            $table->jsonb('before')->nullable();
            $table->jsonb('after')->nullable();
            $table->text('reason');
            $table->foreignUuid('changed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('created_at')->useCurrent();
            $table->index(['key', 'created_at']);
            $table->index('created_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('platform_setting_changes');
        Schema::dropIfExists('platform_settings');
    }
};
