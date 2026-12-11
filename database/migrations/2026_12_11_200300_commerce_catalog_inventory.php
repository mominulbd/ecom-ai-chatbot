<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Commerce (wave 2, additive): categories, product editor fields, stock reservation + movement log,
 * waitlist (demand for sold-out variants), CSV imports, richer delivery zones and per-workspace commerce settings.
 * MONEY: every *_minor column is POISHA.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('product_categories', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->string('name');
            $table->string('name_en')->nullable();
            $table->jsonb('synonyms')->default('[]'); // AI synonyms, e.g. ["sari", "শাড়ি"]
            $table->integer('position')->default(0);
            $table->timestampsTz();

            $table->unique(['workspace_id', 'name']);
        });

        Schema::table('products', function (Blueprint $table): void {
            $table->string('name_en')->nullable()->after('name');
            $table->string('sku')->nullable()->after('name_en'); // base SKU, variants derive from it
            $table->foreignUuid('category_id')->nullable()->after('category')->constrained('product_categories')->nullOnDelete();
            $table->bigInteger('cost_price_minor')->nullable();
            $table->bigInteger('min_price_minor')->nullable(); // AI negotiation floor
            $table->boolean('ai_negotiation')->default(false);
            $table->boolean('hide_when_sold_out')->default(false);
            $table->boolean('low_stock_alert')->default(true);
            $table->integer('low_stock_threshold')->nullable(); // null = workspace default
            $table->jsonb('ai_facts')->default('[]'); // [{"label": "কাপড়", "value": "..."}]
            $table->integer('position')->default(0);
        });

        Schema::table('product_variants', function (Blueprint $table): void {
            $table->integer('reserved_qty')->default(0); // held by confirmed, not yet shipped orders
            $table->boolean('is_active')->default(true);
        });

        Schema::create('stock_movements', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('product_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignUuid('variant_id')->nullable()->constrained('product_variants')->nullOnDelete();
            $table->foreignUuid('order_id')->nullable()->constrained()->nullOnDelete();
            $table->string('reason', 24); // StockMovementReason
            $table->integer('delta')->default(0); // on-hand change
            $table->integer('reserved_delta')->default(0);
            $table->integer('on_hand_after')->default(0);
            $table->integer('reserved_after')->default(0);
            $table->text('note')->nullable();
            $table->string('actor_type', 16)->default('user');
            $table->foreignUuid('actor_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('created_at')->useCurrent();

            $table->index(['variant_id', 'created_at']);
        });
        DB::statement('CREATE INDEX stock_movements_ws_idx ON stock_movements (workspace_id, created_at DESC)');

        Schema::create('stock_waitlist', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('product_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('variant_id')->nullable()->constrained('product_variants')->cascadeOnDelete();
            $table->foreignUuid('contact_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignUuid('conversation_id')->nullable()->constrained()->nullOnDelete();
            $table->integer('quantity')->default(1);
            $table->timestampTz('notified_at')->nullable();
            $table->timestampsTz();

            $table->index(['workspace_id', 'variant_id']);
        });

        Schema::create('product_imports', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->string('status', 16)->default('pending'); // pending | processing | completed | failed
            $table->string('file_name')->nullable();
            $table->string('disk', 32)->default('local');
            $table->string('storage_key')->nullable();
            $table->integer('total_rows')->default(0);
            $table->integer('created_count')->default(0);
            $table->integer('updated_count')->default(0);
            $table->integer('skipped_count')->default(0);
            $table->jsonb('errors')->default('[]');
            $table->foreignUuid('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('finished_at')->nullable();
            $table->timestampsTz();

            $table->index(['workspace_id', 'created_at']);
        });

        Schema::table('delivery_zones', function (Blueprint $table): void {
            $table->text('description')->nullable();
            $table->jsonb('areas')->default('[]'); // district / thana keys this zone covers (kind = area)
            $table->bigInteger('per_kg_minor')->default(0);
            $table->integer('cod_fee_bps')->default(0); // basis points: 100 = 1%
            $table->integer('position')->default(0);
        });
        // Allow several "area" zones: only inside_dhaka / outside_dhaka stay unique per workspace.
        DB::statement('DROP INDEX IF EXISTS zones_ws_kind_uq');
        DB::statement("CREATE UNIQUE INDEX zones_ws_kind_uq ON delivery_zones (workspace_id, kind) WHERE kind IN ('inside_dhaka', 'outside_dhaka')");

        Schema::table('orders', function (Blueprint $table): void {
            $table->string('confirmation_method', 16)->nullable(); // button | call | manual | ai
            $table->timestampTz('confirmation_requested_at')->nullable();
            $table->timestampTz('packed_at')->nullable();
            $table->timestampTz('returned_at')->nullable();
        });

        Schema::create('commerce_settings', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->unique()->constrained()->cascadeOnDelete();
            $table->integer('low_stock_threshold')->default(5);
            $table->jsonb('stock_rules')->default('{}');
            $table->bigInteger('free_delivery_threshold_minor')->nullable();
            $table->boolean('free_delivery_inside_dhaka_only')->default(true);
            $table->boolean('advance_for_high_risk')->default(false);
            $table->string('order_prefix', 12)->default('');
            $table->string('invoice_size', 4)->default('a5'); // a4 | a5
            $table->integer('return_window_days')->default(7);
            $table->integer('auto_cancel_hours')->nullable();
            $table->timestampsTz();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('commerce_settings');
        Schema::table('orders', fn (Blueprint $t) => $t->dropColumn(['confirmation_method', 'confirmation_requested_at', 'packed_at', 'returned_at']));
        DB::statement('DROP INDEX IF EXISTS zones_ws_kind_uq');
        Schema::table('delivery_zones', fn (Blueprint $t) => $t->dropColumn(['description', 'areas', 'per_kg_minor', 'cod_fee_bps', 'position']));
        DB::statement("CREATE UNIQUE INDEX zones_ws_kind_uq ON delivery_zones (workspace_id, kind) WHERE kind <> 'district'");
        Schema::dropIfExists('product_imports');
        Schema::dropIfExists('stock_waitlist');
        Schema::dropIfExists('stock_movements');
        Schema::table('product_variants', fn (Blueprint $t) => $t->dropColumn(['reserved_qty', 'is_active']));
        Schema::table('products', function (Blueprint $t): void {
            $t->dropConstrainedForeignId('category_id');
            $t->dropColumn(['name_en', 'sku', 'cost_price_minor', 'min_price_minor', 'ai_negotiation', 'hide_when_sold_out', 'low_stock_alert', 'low_stock_threshold', 'ai_facts', 'position']);
        });
        Schema::dropIfExists('product_categories');
    }
};
