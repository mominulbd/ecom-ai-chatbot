<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Couriers domain: per-workspace courier connections (encrypted credentials), consignments + their
 * status timeline, smart routing rules, synced rate cards, booking defaults and cached customer risk
 * checks (BDCourier). MONEY columns are poisha.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('courier_accounts', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->string('courier', 24); // CourierCode (steadfast, pathao, redx, carrybee, …, bdcourier)
            $table->string('status', 16)->default('connected'); // CourierAccountStatus
            $table->boolean('is_default')->default(false);
            $table->boolean('is_backup')->default(false);
            $table->text('credentials')->nullable(); // encrypted:array (api keys, client secrets, passwords)
            $table->text('access_token')->nullable(); // encrypted (OAuth couriers)
            $table->text('refresh_token')->nullable(); // encrypted
            $table->timestampTz('token_expires_at')->nullable();
            $table->string('webhook_token_hash', 64)->nullable(); // sha256 of the per-account webhook secret
            $table->string('store_id')->nullable();
            $table->string('store_name')->nullable();
            $table->string('key_hint')->nullable(); // e.g. "sf_live_••••8f2a" (never the secret)
            $table->string('usage_label')->nullable(); // "ঢাকার বাইরে ও চট্টগ্রাম"
            $table->jsonb('settings')->default('{}'); // zones, cod_sync, delivery_type, item_type …
            $table->timestampTz('last_tested_at')->nullable();
            $table->boolean('last_test_ok')->nullable();
            $table->integer('last_test_latency_ms')->nullable();
            $table->string('last_test_error')->nullable();
            $table->bigInteger('balance_minor')->nullable();
            $table->foreignUuid('connected_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampsTz();

            $table->unique(['workspace_id', 'courier']);
        });
        DB::statement('CREATE UNIQUE INDEX courier_accounts_webhook_uq ON courier_accounts (webhook_token_hash) WHERE webhook_token_hash IS NOT NULL');

        Schema::create('courier_consignments', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('order_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('courier_account_id')->nullable()->constrained()->nullOnDelete();
            $table->string('courier', 24);
            $table->string('consignment_id')->nullable(); // courier's id
            $table->string('tracking_code')->nullable();
            $table->string('invoice')->nullable(); // our merchant order id sent to the courier
            $table->string('status', 24)->default('pending'); // ConsignmentStatus
            $table->string('raw_status')->nullable();
            $table->bigInteger('cod_amount_minor')->default(0);
            $table->bigInteger('delivery_charge_minor')->nullable();
            $table->integer('weight_grams')->nullable();
            $table->string('delivery_type', 16)->default('home');
            $table->text('note')->nullable();
            $table->text('tracking_url')->nullable();
            $table->foreignUuid('booked_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('booked_via', 16)->default('manual'); // manual | auto | api
            $table->timestampTz('booked_at')->nullable();
            $table->timestampTz('delivered_at')->nullable();
            $table->timestampTz('cancelled_at')->nullable();
            $table->timestampTz('last_synced_at')->nullable();
            $table->string('error')->nullable();
            $table->jsonb('meta')->default('{}');
            $table->timestampsTz();

            $table->index(['workspace_id', 'order_id']);
            $table->index(['workspace_id', 'status']);
        });
        DB::statement('CREATE UNIQUE INDEX courier_consignments_ext_uq ON courier_consignments (workspace_id, courier, consignment_id) WHERE consignment_id IS NOT NULL');

        Schema::create('courier_consignment_events', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('consignment_id')->constrained('courier_consignments')->cascadeOnDelete();
            $table->string('status', 24);
            $table->string('raw_status')->nullable();
            $table->text('note')->nullable();
            $table->string('source', 16); // CourierEventSource
            $table->string('dedupe_key', 64);
            $table->timestampTz('occurred_at');
            $table->timestampTz('created_at')->useCurrent();

            $table->unique(['consignment_id', 'dedupe_key']);
            $table->index('workspace_id');
        });

        Schema::create('courier_routing_rules', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->integer('position');
            $table->string('condition', 24); // RoutingCondition
            $table->jsonb('params')->default('{}');
            $table->string('action', 24)->default('book'); // RoutingAction
            $table->string('courier', 24)->nullable();
            $table->string('backup_courier', 24)->nullable();
            $table->boolean('is_active')->default(true);
            $table->integer('matched_count')->default(0);
            $table->timestampsTz();

            $table->index(['workspace_id', 'position']);
        });

        Schema::create('courier_rates', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->string('courier', 24);
            $table->string('zone', 16); // CourierZone
            $table->bigInteger('charge_minor');
            $table->integer('cod_fee_bps')->default(100); // 100 bps = 1%
            $table->string('pickup_note')->nullable();
            $table->boolean('pickup_closed')->default(false);
            $table->timestampTz('synced_at')->nullable();
            $table->timestampsTz();

            $table->unique(['workspace_id', 'courier', 'zone']);
        });

        Schema::create('courier_settings', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->unique()->constrained()->cascadeOnDelete();
            $table->boolean('auto_select')->default(true);
            $table->boolean('auto_book_on_confirm')->default(true);
            $table->text('pickup_address')->nullable();
            $table->integer('default_weight_grams')->default(500);
            $table->text('delivery_note')->nullable();
            $table->boolean('fallback_enabled')->default(true);
            $table->boolean('send_tracking_link')->default(true);
            $table->boolean('risk_check_enabled')->default(true);
            $table->boolean('new_customer_caution')->default(true);
            $table->boolean('show_risk_badge')->default(true);
            $table->boolean('block_reported')->default(false);
            $table->integer('monthly_check_quota')->default(5000);
            $table->timestampsTz();
        });

        Schema::create('customer_risk_checks', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->string('phone', 20); // E.164
            $table->foreignUuid('contact_id')->nullable()->constrained()->nullOnDelete();
            $table->string('provider', 16)->default('bdcourier');
            $table->integer('total_parcels')->default(0);
            $table->integer('delivered_parcels')->default(0);
            $table->integer('cancelled_parcels')->default(0);
            $table->integer('success_rate')->nullable(); // 0–100, null = no history
            $table->string('tier', 16); // RiskTier
            $table->jsonb('couriers')->default('[]'); // [{courier, total, delivered, cancelled, rate}]
            $table->jsonb('raw')->nullable();
            $table->timestampTz('checked_at');
            $table->timestampTz('expires_at');
            $table->timestampsTz();

            $table->unique(['workspace_id', 'phone', 'provider']);
            $table->index('contact_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('customer_risk_checks');
        Schema::dropIfExists('courier_settings');
        Schema::dropIfExists('courier_rates');
        Schema::dropIfExists('courier_routing_rules');
        Schema::dropIfExists('courier_consignment_events');
        Schema::dropIfExists('courier_consignments');
        Schema::dropIfExists('courier_accounts');
    }
};
