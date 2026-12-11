<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Catalog, media, delivery zones and orders.
 * MONEY: every *_minor column is an integer amount of POISHA (1 BDT = 100 poisha). Currency is always BDT.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('media_assets', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->string('kind', 16); // MediaKind
            $table->string('purpose', 32); // product_image | message_attachment | knowledge_document | workspace_logo | avatar
            $table->string('disk', 32)->default('s3');
            $table->string('bucket');
            $table->string('storage_key');
            $table->string('file_name')->nullable();
            $table->string('mime_type');
            $table->bigInteger('size_bytes')->default(0);
            $table->integer('width')->nullable();
            $table->integer('height')->nullable();
            $table->integer('duration_sec')->nullable();
            $table->string('checksum_sha256', 64)->nullable();
            $table->text('source_url')->nullable(); // original provider URL (Meta CDN)
            $table->text('transcript')->nullable(); // voice-note transcription
            $table->string('status', 16)->default('pending'); // MediaStatus
            $table->foreignUuid('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampsTz();

            $table->unique(['bucket', 'storage_key']);
        });
        DB::statement('CREATE INDEX media_ws_idx ON media_assets (workspace_id, created_at DESC)');

        Schema::create('products', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->string('name');
            $table->text('description')->nullable();
            $table->string('category')->nullable();
            $table->string('status', 16)->default('active'); // ProductStatus
            $table->jsonb('tags')->default('[]');
            $table->jsonb('option_names')->default('[]'); // e.g. ["সাইজ", "রং"]
            $table->string('embedding_model')->nullable();
            $table->timestampsTz();
            $table->softDeletesTz();

            $table->index(['workspace_id', 'category']);
        });
        DB::statement('ALTER TABLE products ADD COLUMN embedding vector(1536)');
        DB::statement('CREATE INDEX products_ws_status_idx ON products (workspace_id, status, updated_at DESC)');
        DB::statement('CREATE INDEX products_embedding_hnsw ON products USING hnsw (embedding vector_cosine_ops)');
        DB::statement('CREATE INDEX products_name_trgm_idx ON products USING gin (name gin_trgm_ops)');

        Schema::create('product_variants', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('product_id')->constrained()->cascadeOnDelete();
            $table->string('sku')->nullable();
            $table->string('title')->default('Default');
            $table->jsonb('options')->default('{}'); // {"সাইজ": "M", "রং": "লাল"}
            $table->bigInteger('price_minor');
            $table->bigInteger('compare_at_price_minor')->nullable();
            $table->integer('stock_qty')->default(0);
            $table->boolean('track_stock')->default(true);
            $table->boolean('is_default')->default(false);
            $table->integer('position')->default(0);
            $table->timestampsTz();
            $table->softDeletesTz();

            $table->index(['product_id', 'position']);
            $table->index('workspace_id');
        });
        DB::statement('CREATE UNIQUE INDEX variants_ws_sku_uq ON product_variants (workspace_id, sku) WHERE sku IS NOT NULL AND deleted_at IS NULL');

        Schema::create('product_images', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('product_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('variant_id')->nullable()->constrained('product_variants')->nullOnDelete();
            $table->foreignUuid('media_asset_id')->nullable()->constrained()->nullOnDelete();
            $table->text('url');
            $table->string('alt')->nullable();
            $table->integer('position')->default(0);
            $table->timestampTz('created_at')->useCurrent();

            $table->index(['product_id', 'position']);
            $table->index('workspace_id');
        });

        /*
         * One inside_dhaka and one outside_dhaka row per workspace, plus optional per-district overrides.
         * Resolution: district override > inside_dhaka (district = dhaka) > outside_dhaka.
         */
        Schema::create('delivery_zones', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->string('kind', 16); // DeliveryZoneKind
            $table->string('district')->nullable();
            $table->string('name');
            $table->bigInteger('charge_minor');
            $table->integer('min_days')->nullable();
            $table->integer('max_days')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestampsTz();

            $table->index('workspace_id');
        });
        DB::statement("CREATE UNIQUE INDEX zones_ws_kind_uq ON delivery_zones (workspace_id, kind) WHERE kind <> 'district'");
        DB::statement("CREATE UNIQUE INDEX zones_ws_district_uq ON delivery_zones (workspace_id, district) WHERE kind = 'district'");

        Schema::create('orders', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->integer('number'); // per-workspace, from workspace_sequences('order'), starts at 1001
            $table->string('status', 16)->default('draft'); // OrderStatus
            $table->string('source', 16)->default('manual'); // OrderSource
            $table->string('payment_method', 16)->default('cod'); // PaymentMethod
            $table->string('payment_status', 16)->default('unpaid'); // PaymentStatus
            $table->foreignUuid('contact_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignUuid('conversation_id')->nullable()->constrained()->nullOnDelete();
            $table->string('customer_name');
            $table->string('customer_phone', 20);
            $table->text('shipping_address');
            $table->string('district')->nullable();
            $table->string('area')->nullable();
            $table->foreignUuid('delivery_zone_id')->nullable()->constrained()->nullOnDelete();
            $table->bigInteger('subtotal_minor')->default(0);
            $table->bigInteger('delivery_charge_minor')->default(0);
            $table->bigInteger('discount_minor')->default(0);
            $table->bigInteger('total_minor')->default(0);
            $table->text('note')->nullable();
            $table->text('internal_note')->nullable();
            $table->string('created_by_type', 16)->default('user'); // ActorType
            $table->foreignUuid('created_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->text('cancel_reason')->nullable();
            $table->timestampTz('confirmed_at')->nullable();
            $table->timestampTz('shipped_at')->nullable();
            $table->timestampTz('delivered_at')->nullable();
            $table->timestampTz('cancelled_at')->nullable();
            $table->timestampsTz();

            $table->unique(['workspace_id', 'number']);
            $table->index(['workspace_id', 'customer_phone']);
            $table->index('contact_id');
        });
        DB::statement('CREATE INDEX orders_ws_status_idx ON orders (workspace_id, status, created_at DESC)');
        DB::statement('CREATE INDEX orders_ws_created_idx ON orders (workspace_id, created_at DESC)');

        Schema::create('order_items', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('order_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('product_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignUuid('variant_id')->nullable()->constrained('product_variants')->nullOnDelete();
            // Snapshots at order time.
            $table->string('product_name');
            $table->string('variant_title')->nullable();
            $table->string('sku')->nullable();
            $table->text('image_url')->nullable();
            $table->bigInteger('unit_price_minor');
            $table->integer('quantity');
            $table->bigInteger('line_total_minor');
            $table->timestampTz('created_at')->useCurrent();

            $table->index('order_id');
            $table->index('workspace_id');
        });

        Schema::create('order_events', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('order_id')->constrained()->cascadeOnDelete();
            $table->string('from_status', 16)->nullable();
            $table->string('to_status', 16);
            $table->string('actor_type', 16); // ActorType
            $table->foreignUuid('actor_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->text('note')->nullable();
            $table->timestampTz('created_at')->useCurrent();

            $table->index(['order_id', 'created_at']);
            $table->index('workspace_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('order_events');
        Schema::dropIfExists('order_items');
        Schema::dropIfExists('orders');
        Schema::dropIfExists('delivery_zones');
        Schema::dropIfExists('product_images');
        Schema::dropIfExists('product_variants');
        Schema::dropIfExists('products');
        Schema::dropIfExists('media_assets');
    }
};
