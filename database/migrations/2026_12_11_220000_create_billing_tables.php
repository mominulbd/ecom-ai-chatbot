<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Billing (additive): SaaS plans (platform), per-workspace subscription (30-day passes, trial, grace),
 * payments (SSLCommerz / bKash / manual), invoices (VAT-inclusive, Mushak-6.3), top-up credit ledger,
 * coupons, and the merchant's own customer payment-method settings (COD, bKash, Nagad, ...).
 */
return new class extends Migration
{
    public function up(): void
    {
        // Platform table (no workspace): editable by platform admins.
        Schema::create('plans', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->string('key', 32)->unique(); // free | starter | growth | pro
            $table->string('name');
            $table->jsonb('tagline')->default('{}'); // {bn, en}
            $table->bigInteger('price_minor')->default(0); // per 30-day pass, VAT inclusive
            $table->bigInteger('annual_price_minor')->nullable(); // pay 10, get 12
            $table->integer('ai_replies')->default(0); // per 30-day cycle
            $table->jsonb('limits')->default('{}'); // seats, fb_pages, ig_accounts, wa_numbers, workspaces, products, knowledge_files (null = unlimited)
            $table->jsonb('features')->default('{}'); // feature => bool|string
            $table->integer('sort')->default(0);
            $table->boolean('is_active')->default(true);
            $table->boolean('is_public')->default(true);
            $table->timestampsTz();
        });

        Schema::create('subscriptions', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->string('plan_key', 32);
            $table->string('status', 16); // SubscriptionStatus
            $table->string('billing_cycle', 16)->default('monthly'); // monthly | annual
            // The current 30-day AI-reply cycle (quota window).
            $table->timestampTz('current_period_start');
            $table->timestampTz('current_period_end');
            // Paid through (= period end for monthly passes; +360 days for annual). Null on free.
            $table->timestampTz('ends_at')->nullable();
            $table->timestampTz('trial_ends_at')->nullable();
            $table->timestampTz('grace_ends_at')->nullable();
            $table->integer('ai_replies_quota')->default(0);
            $table->integer('credit_balance')->default(0); // top-up credits (do not expire)
            $table->integer('overflow_debited')->default(0); // overflow already written to the ledger this cycle
            $table->jsonb('addons')->default('{}'); // {seats: 1, fb_ig: 0, wa_numbers: 0}
            $table->jsonb('billing_details')->default('{}'); // {name, bin, address, email}
            $table->jsonb('notices')->default('{}'); // reminders / usage alerts already sent (dedupe keys)
            $table->string('last_payment_method', 32)->nullable();
            $table->string('last_payment_label')->nullable(); // "bKash · 01711-***789"
            $table->timestampsTz();

            $table->unique('workspace_id');
            $table->index(['status', 'current_period_end']);
        });

        Schema::create('coupons', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->string('code', 32)->unique();
            $table->integer('percent_off')->nullable();
            $table->bigInteger('amount_off_minor')->nullable();
            $table->string('applies_to', 16)->default('any'); // any | plan | topup
            $table->timestampTz('starts_at')->nullable();
            $table->timestampTz('ends_at')->nullable();
            $table->integer('max_redemptions')->nullable();
            $table->integer('redemptions')->default(0);
            $table->boolean('is_active')->default(true);
            $table->timestampsTz();
        });

        Schema::create('payments', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->string('purpose', 16); // plan | topup | order_advance
            $table->string('gateway', 16); // sslcommerz | bkash | manual
            $table->string('method', 16)->nullable(); // bkash | nagad | card | rocket | bank
            $table->string('status', 24)->default('pending'); // PaymentStatus (billing)
            $table->bigInteger('amount_minor');
            $table->bigInteger('discount_minor')->default(0);
            $table->string('currency', 3)->default('BDT');
            $table->string('plan_key', 32)->nullable();
            $table->string('billing_cycle', 16)->nullable();
            $table->integer('credits')->nullable(); // top-up pack size
            $table->foreignUuid('coupon_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignUuid('order_id')->nullable()->constrained()->nullOnDelete();
            $table->string('tran_id', 64)->unique(); // our merchant transaction id
            $table->string('gateway_ref')->nullable(); // bKash paymentID / SSLCommerz sessionkey
            $table->string('gateway_trx_id')->nullable(); // bKash trxID / SSLCommerz bank_tran_id / manual TrxID
            $table->string('val_id')->nullable();
            $table->string('payer_label')->nullable(); // "bKash · 01711-***789", "Visa ••4421"
            $table->text('redirect_url')->nullable();
            $table->jsonb('raw')->default('{}'); // gateway payloads (init/ipn/validation/execute)
            $table->text('failure_reason')->nullable();
            $table->foreignUuid('created_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('paid_at')->nullable();
            $table->timestampsTz();

            $table->index(['workspace_id', 'created_at']);
            $table->index('gateway_ref');
        });

        DB::statement('CREATE SEQUENCE IF NOT EXISTS billing_invoice_number_seq START 101');

        Schema::create('invoices', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('payment_id')->nullable()->constrained()->nullOnDelete();
            $table->string('number', 32)->unique(); // INV-2026-11-0412
            $table->string('status', 16); // paid | failed | refunded
            $table->string('description');
            $table->timestampTz('period_start')->nullable();
            $table->timestampTz('period_end')->nullable();
            $table->integer('quantity')->default(1);
            $table->bigInteger('subtotal_minor'); // excl. VAT
            $table->bigInteger('vat_minor');
            $table->bigInteger('total_minor'); // incl. VAT
            $table->integer('vat_rate_bp')->default(1500);
            $table->jsonb('buyer')->default('{}');
            $table->jsonb('seller')->default('{}');
            $table->timestampTz('issued_at');
            $table->timestampsTz();

            $table->index(['workspace_id', 'issued_at']);
        });

        Schema::create('credit_ledger_entries', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->string('type', 16); // topup | usage | voice | adjustment | plan_grant | expiry_check
            $table->integer('delta');
            $table->integer('balance_after');
            $table->string('description');
            $table->string('reference', 64);
            $table->foreignUuid('payment_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignUuid('actor_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('occurred_at');
            $table->timestampsTz();

            $table->index(['workspace_id', 'occurred_at']);
            $table->unique(['workspace_id', 'reference']);
        });

        // The merchant's own customer payment methods + advance-payment rules (Settings → Payment methods).
        Schema::create('payment_settings', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->jsonb('methods')->default('{}'); // {cod: {enabled, cod_limit_minor}, bkash: {enabled, number, ...}, ...}
            $table->jsonb('rules')->default('{}'); // advance-payment + verification rules
            $table->text('credentials')->nullable(); // encrypted JSON: merchant gateway credentials
            $table->timestampsTz();

            $table->unique('workspace_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('payment_settings');
        Schema::dropIfExists('credit_ledger_entries');
        Schema::dropIfExists('invoices');
        DB::statement('DROP SEQUENCE IF EXISTS billing_invoice_number_seq');
        Schema::dropIfExists('payments');
        Schema::dropIfExists('coupons');
        Schema::dropIfExists('subscriptions');
        Schema::dropIfExists('plans');
    }
};
