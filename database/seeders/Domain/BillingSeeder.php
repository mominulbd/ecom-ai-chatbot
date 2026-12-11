<?php

declare(strict_types=1);

namespace Database\Seeders\Domain;

use App\Actions\Billing\CompletePayment;
use App\Actions\Billing\Pricing;
use App\Actions\Billing\StartTrial;
use App\Enums\Billing\BillingCycle;
use App\Enums\Billing\BillingPaymentStatus;
use App\Enums\Billing\CheckoutMethod;
use App\Enums\Billing\InvoiceStatus;
use App\Enums\Billing\PaymentGateway;
use App\Enums\Billing\PaymentPurpose;
use App\Enums\Billing\SubscriptionStatus;
use App\Models\Coupon;
use App\Models\Invoice;
use App\Models\Payment;
use App\Models\PaymentSetting;
use App\Models\Plan;
use App\Models\Subscription;
use App\Models\Workspace;
use App\Services\Billing\Entitlements;
use App\Support\Tenancy\CurrentWorkspace;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Billing demo data (idempotent):
 * - the four plans (§4.2), a launch coupon EID2026;
 * - "Demo Fashion BD": Growth trial (day 5 of 14) with 312 / 500 AI replies used, a paid 2,500 top-up (Nagad),
 *   a failed bKash top-up, payment methods (COD + bKash on, Nagad not connected, Rocket + bank manual);
 * - other demo tenants: Starter / Growth active passes with payment history.
 *
 *     php artisan db:seed --class='Database\Seeders\Domain\BillingSeeder'
 */
class BillingSeeder extends Seeder
{
    public function run(): void
    {
        $this->plans();

        Coupon::query()->updateOrCreate(['code' => 'EID2026'], [
            'percent_off' => 10, 'applies_to' => 'any', 'is_active' => true,
            'starts_at' => now()->subMonth(), 'ends_at' => now()->addMonths(6),
        ]);

        $demo = Workspace::query()->where('slug', DatabaseSeeder::DEMO_SLUG)->first();
        if ($demo !== null) {
            CurrentWorkspace::runAs($demo, fn () => $this->demo($demo));
        }

        foreach (['dhaka-jamdani-house' => 'growth', 'glow-skincare-bd' => 'growth', 'gadget-bari-bd' => 'starter', 'demo-second-shop' => 'starter'] as $slug => $plan) {
            $ws = Workspace::query()->where('slug', $slug)->first();
            if ($ws !== null) {
                CurrentWorkspace::runAs($ws, fn () => $this->activePass($ws, $plan));
            }
        }

        app(Entitlements::class)->flush();
    }

    private function plans(): void
    {
        $plans = [
            'free' => [
                'name' => 'Free', 'sort' => 1, 'price' => 0, 'annual' => null, 'ai' => 100,
                'tagline' => ['bn' => 'শুরু করে দেখার জন্য', 'en' => 'To get started'],
                'limits' => ['fb_pages' => 1, 'ig_accounts' => 1, 'wa_numbers' => 0, 'seats' => 1, 'workspaces' => 1, 'products' => 25, 'knowledge_files' => 3],
                'features' => ['test_lab' => 'sandbox', 'playbooks' => 'welcome_comment', 'steadfast' => false, 'pathao_redx' => false, 'risk_score' => false, 'analytics' => 'home', 'csv_export' => false, 'history_days' => 90, 'audit_days' => 0, 'support' => 'tutorials', 'voice_notes' => true, 'voice_calls' => false],
            ],
            'starter' => [
                'name' => 'Starter', 'sort' => 2, 'price' => 99900, 'annual' => 999000, 'ai' => 1500,
                'tagline' => ['bn' => 'নতুন f-commerce পেজের জন্য', 'en' => 'For new f-commerce pages'],
                'limits' => ['fb_pages' => 1, 'ig_accounts' => 1, 'wa_numbers' => 1, 'seats' => 2, 'workspaces' => 1, 'products' => 200, 'knowledge_files' => 10],
                'features' => ['test_lab' => 'saved_tests', 'playbooks' => 'all_mvp', 'steadfast' => true, 'pathao_redx' => false, 'risk_score' => false, 'analytics' => 'sales', 'csv_export' => false, 'history_days' => 365, 'audit_days' => 30, 'support' => 'ticket', 'voice_notes' => true, 'voice_calls' => false],
            ],
            'growth' => [
                'name' => 'Growth', 'sort' => 3, 'price' => 249900, 'annual' => 2499000, 'ai' => 5000,
                'tagline' => ['bn' => 'বাড়তে থাকা পেজ ও ছোট টিমের জন্য', 'en' => 'For growing pages and small teams'],
                'limits' => ['fb_pages' => 3, 'ig_accounts' => 3, 'wa_numbers' => 2, 'seats' => 5, 'workspaces' => 1, 'products' => 2000, 'knowledge_files' => 50],
                'features' => ['test_lab' => 'regression', 'playbooks' => 'all', 'steadfast' => true, 'pathao_redx' => true, 'risk_score' => true, 'analytics' => 'full', 'csv_export' => true, 'history_days' => 730, 'audit_days' => 90, 'support' => 'whatsapp', 'voice_notes' => true, 'voice_calls' => 'metered', 'popular' => true],
            ],
            'pro' => [
                'name' => 'Pro', 'sort' => 4, 'price' => 599900, 'annual' => 5999000, 'ai' => 12000,
                'tagline' => ['bn' => 'বড় টিম ও একাধিক ব্র্যান্ডের জন্য', 'en' => 'For big teams and several brands'],
                'limits' => ['fb_pages' => 10, 'ig_accounts' => 10, 'wa_numbers' => 5, 'seats' => 15, 'workspaces' => 3, 'products' => null, 'knowledge_files' => 200],
                'features' => ['test_lab' => 'simulations', 'playbooks' => 'all', 'steadfast' => true, 'pathao_redx' => true, 'risk_score' => true, 'analytics' => 'agent', 'csv_export' => true, 'history_days' => 1095, 'audit_days' => 365, 'support' => 'priority', 'voice_notes' => true, 'voice_calls' => 'metered_discount'],
            ],
        ];

        foreach ($plans as $key => $p) {
            Plan::query()->updateOrCreate(['key' => $key], [
                'name' => $p['name'], 'tagline' => $p['tagline'], 'price_minor' => $p['price'], 'annual_price_minor' => $p['annual'],
                'ai_replies' => $p['ai'], 'limits' => $p['limits'], 'features' => $p['features'], 'sort' => $p['sort'],
                'is_active' => true, 'is_public' => true,
            ]);
        }
    }

    private function demo(Workspace $ws): void
    {
        app(StartTrial::class)->handle($ws);
        $start = now()->subDays(4)->setTime(10, 15);
        $owner = $ws->owner;

        /** @var Subscription $sub */
        $sub = Subscription::query()->forWorkspace($ws)->firstOrFail();
        $sub->forceFill([
            'plan_key' => 'growth',
            'status' => SubscriptionStatus::Trialing,
            'billing_cycle' => BillingCycle::Monthly,
            'current_period_start' => $start,
            'current_period_end' => $start->copy()->addDays(14),
            'trial_ends_at' => $start->copy()->addDays(14),
            'ends_at' => null,
            'grace_ends_at' => null,
            'ai_replies_quota' => 500,
            'billing_details' => [
                'name' => 'ঢাকা ফ্যাশন হাউস',
                'bin' => '004567891-0101',
                'address' => '২৩/৪ মিরপুর রোড, ধানমন্ডি, ঢাকা ১২০৫',
                'email' => $owner->email ?? 'owner@demo.test',
            ],
        ])->save();

        // 312 AI replies in the 5 trial days (insertOrIgnore elsewhere keeps these values).
        $values = [48, 61, 70, 66, 67];
        foreach ($values as $i => $value) {
            DB::table('usage_counters')->updateOrInsert(
                ['workspace_id' => $ws->id, 'day' => $start->copy()->addDays($i)->setTimezone('Asia/Dhaka')->toDateString(), 'metric' => 'ai_replies'],
                ['id' => (string) Str::uuid7(), 'value' => $value, 'updated_at' => now()],
            );
        }
        DB::table('usage_counters')->updateOrInsert(
            ['workspace_id' => $ws->id, 'day' => now('Asia/Dhaka')->toDateString(), 'metric' => 'voice_notes'],
            ['id' => (string) Str::uuid7(), 'value' => 18, 'updated_at' => now()],
        );

        // Payment history: a paid 2,500 top-up (Nagad via SSLCommerz) and a failed bKash top-up.
        if (! Payment::query()->where('tran_id', 'EACSEEDTOPUP01')->exists()) {
            $paid = $this->payment('EACSEEDTOPUP01', PaymentPurpose::Topup, PaymentGateway::SslCommerz, CheckoutMethod::Nagad, 100000, credits: 2500, at: now()->subDays(3)->setTime(14, 41));
            app(CompletePayment::class)->handle($paid, ['gateway_trx_id' => '7N2K9XQ4LP', 'val_id' => 'seed-val-1', 'payer_label' => 'Nagad']);
            Payment::query()->whereKey($paid->id)->update(['paid_at' => now()->subDays(3)->setTime(14, 41)]);
            Invoice::query()->where('payment_id', $paid->id)->update(['issued_at' => now()->subDays(3)->setTime(14, 41)]);
            DB::table('credit_ledger_entries')->where('payment_id', $paid->id)->update(['occurred_at' => now()->subDays(3)->setTime(14, 41)]);
        }

        if (! Payment::query()->where('tran_id', 'EACSEEDFAIL01')->exists()) {
            $failed = $this->payment('EACSEEDFAIL01', PaymentPurpose::Topup, PaymentGateway::Bkash, CheckoutMethod::Bkash, 25000, credits: 500, at: now()->subDays(1)->setTime(21, 5));
            $failed->forceFill(['status' => BillingPaymentStatus::Failed, 'failure_reason' => 'bKash failure: insufficient balance'])->save();
            [$net, $vat] = Pricing::splitVat(25000);
            Invoice::query()->create([
                'payment_id' => $failed->id, 'number' => 'INV-'.now('Asia/Dhaka')->format('Y-m').'-0099', 'status' => InvoiceStatus::Failed,
                'description' => 'টপ-আপ · ৫০০ AI রিপ্লাই', 'subtotal_minor' => $net, 'vat_minor' => $vat, 'total_minor' => 25000,
                'buyer' => $sub->billing_details, 'seller' => config('billing.seller'), 'issued_at' => now()->subDays(1)->setTime(21, 5),
            ]);
        }

        Subscription::query()->forWorkspace($ws)->update(['last_payment_method' => 'nagad', 'last_payment_label' => 'Nagad']);

        $settings = PaymentSetting::current();
        $settings->forceFill([
            'methods' => [
                'cod' => ['enabled' => true, 'cod_limit_minor' => 1500000, 'advance_outside_dhaka' => true],
                'bkash' => ['enabled' => true, 'number' => '01712345678', 'auto_verify' => true],
                'nagad' => ['enabled' => false, 'number' => null],
                'rocket' => ['enabled' => false, 'number' => '01812345678', 'account_type' => 'personal'],
                'bank' => ['enabled' => false, 'bank_name' => 'City Bank', 'account_name' => 'Dhaka Fashion House', 'account_number' => '2103456784410', 'branch' => 'Dhanmondi'],
                'card' => ['enabled' => false],
            ],
            'rules' => PaymentSetting::DEFAULT_RULES,
        ])->save();
    }

    private function activePass(Workspace $ws, string $planKey): void
    {
        app(StartTrial::class)->handle($ws);
        $plan = Plan::query()->where('key', $planKey)->firstOrFail();
        $start = now()->subDays(12)->setTime(11, 0);

        Subscription::query()->forWorkspace($ws)->firstOrFail()->forceFill([
            'plan_key' => $planKey, 'status' => SubscriptionStatus::Active, 'billing_cycle' => BillingCycle::Monthly,
            'current_period_start' => $start, 'current_period_end' => $start->copy()->addDays(30), 'ends_at' => $start->copy()->addDays(30),
            'trial_ends_at' => null, 'grace_ends_at' => null, 'ai_replies_quota' => $plan->ai_replies,
            'last_payment_method' => 'bkash', 'last_payment_label' => 'bKash · 01711-***789',
        ])->save();

        $tran = 'EACSEED'.strtoupper(substr(md5($ws->id), 0, 7));
        if (! Payment::query()->where('tran_id', $tran)->exists()) {
            $p = $this->payment($tran, PaymentPurpose::Plan, PaymentGateway::Bkash, CheckoutMethod::Bkash, $plan->price_minor, plan: $planKey, at: $start);
            $p->forceFill(['status' => BillingPaymentStatus::Paid, 'paid_at' => $start, 'gateway_trx_id' => 'BK'.strtoupper(Str::random(8)), 'payer_label' => 'bKash · 01711-***789'])->save();
            [$net, $vat] = Pricing::splitVat($p->amount_minor);
            $seq = (int) DB::selectOne("SELECT nextval('billing_invoice_number_seq') AS n")->n;
            Invoice::query()->create([
                'payment_id' => $p->id, 'number' => sprintf('INV-%s-%04d', $start->format('Y-m'), $seq), 'status' => InvoiceStatus::Paid,
                'description' => $plan->name.' প্ল্যান — ৩০ দিনের পাস', 'period_start' => $start, 'period_end' => $start->copy()->addDays(30),
                'subtotal_minor' => $net, 'vat_minor' => $vat, 'total_minor' => $p->amount_minor,
                'buyer' => ['name' => $ws->name], 'seller' => config('billing.seller'), 'issued_at' => $start,
            ]);
        }
    }

    private function payment(string $tran, PaymentPurpose $purpose, PaymentGateway $gateway, CheckoutMethod $method, int $amount, ?int $credits = null, ?string $plan = null, ?\DateTimeInterface $at = null): Payment
    {
        $p = Payment::query()->create([
            'purpose' => $purpose, 'gateway' => $gateway, 'method' => $method, 'status' => BillingPaymentStatus::Pending,
            'amount_minor' => $amount, 'credits' => $credits, 'plan_key' => $plan,
            'billing_cycle' => $plan ? BillingCycle::Monthly : null, 'tran_id' => $tran,
        ]);
        if ($at !== null) {
            Payment::query()->whereKey($p->id)->update(['created_at' => $at, 'updated_at' => $at]);
        }

        return $p->refresh();
    }
}
