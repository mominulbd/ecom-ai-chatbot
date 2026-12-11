<?php

declare(strict_types=1);

namespace Database\Seeders\Domain;

use App\Enums\Couriers\ConsignmentStatus;
use App\Enums\Couriers\CourierAccountStatus;
use App\Enums\Couriers\CourierCode;
use App\Enums\Couriers\CourierEventSource;
use App\Enums\Couriers\CourierZone;
use App\Enums\Couriers\RiskTier;
use App\Enums\Couriers\RoutingAction;
use App\Enums\Couriers\RoutingCondition;
use App\Enums\OrderStatus;
use App\Models\Contact;
use App\Models\CourierAccount;
use App\Models\CourierConsignment;
use App\Models\CourierRate;
use App\Models\CourierRoutingRule;
use App\Models\CourierSetting;
use App\Models\CustomerRiskCheck;
use App\Models\Order;
use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Demo couriers (Figma 87:8631): Steadfast (default) + Pathao + CarryBee connected, RedX with an expired
 * token (last test 401), BDCourier fraud check; 5 routing rules, rate card, booking defaults, cached risk
 * checks for seeded contacts and consignments on shipped/delivered/returned orders. Fake credentials. Idempotent.
 */
class CouriersSeeder extends Seeder
{
    public function run(): void
    {
        $ws = CurrentWorkspace::find() ?? Workspace::query()->where('slug', DatabaseSeeder::DEMO_SLUG)->first();
        if (! $ws) {
            return;
        }
        CurrentWorkspace::runAs($ws, fn () => DB::transaction(fn () => $this->seed($ws)));
    }

    private function seed(Workspace $ws): void
    {
        $accounts = $this->accounts($ws);
        $this->rules();
        $this->rates();
        CourierSetting::current()->update([
            'auto_select' => true,
            'auto_book_on_confirm' => true,
            'pickup_address' => 'বাড়ি ১২, রোড ৩, মিরপুর ১০, ঢাকা ১২১৬',
            'default_weight_grams' => 500,
            'delivery_note' => 'ফোন করে আসবেন, খোলার আগে টাকা দিতে হবে না',
            'fallback_enabled' => true,
            'send_tracking_link' => true,
            'risk_check_enabled' => true,
            'new_customer_caution' => true,
            'show_risk_badge' => true,
            'block_reported' => false,
        ]);
        $this->riskChecks();
        $this->consignments($accounts);
    }

    /** @return array<string, CourierAccount> */
    private function accounts(Workspace $ws): array
    {
        $rows = [
            'steadfast' => [
                'credentials' => ['api_key' => 'sf_live_demo0000000008f2a', 'secret_key' => 'demo-secret-steadfast'],
                'key_hint' => 'sf_live_••••8f2a', 'store_name' => 'DFH Mirpur', 'usage_label' => 'ঢাকার বাইরে (ডিফল্ট)',
                'is_default' => true, 'balance_minor' => 1248000, 'last_test_latency_ms' => 184, 'tested' => now()->subMinutes(2),
                'settings' => ['zones' => ['outside_dhaka']],
            ],
            'pathao' => [
                'credentials' => ['client_id' => 'pt_demo_client', 'client_secret' => 'demo-secret', 'username' => 'owner@demo.test', 'password' => 'demo'],
                'key_hint' => 'pt_demo_••••ient', 'store_id' => '148', 'store_name' => 'Dhaka Fashion House — Mirpur', 'usage_label' => 'ঢাকার ভিতরে (দ্রুততম)',
                'last_test_latency_ms' => 231, 'tested' => now()->setTime(10, 15)->min(now()),
                'access_token' => 'demo-access-token', 'token_expires_at' => now()->addDays(4),
                'settings' => ['zones' => ['inside_dhaka'], 'stores' => [['id' => '148', 'name' => 'Dhaka Fashion House — Mirpur']]],
            ],
            'carrybee' => [
                'credentials' => ['client_id' => 'cb_live_7Q2x000041d', 'client_secret' => 'demo-secret', 'client_context' => 'demo'],
                'key_hint' => 'cb_••••41d', 'store_id' => '10482', 'store_name' => 'DFH Mirpur', 'usage_label' => 'সাব-এরিয়া (সাভার, গাজীপুর)',
                'balance_minor' => 1240000, 'last_test_latency_ms' => 196, 'tested' => now()->subHour(),
                'settings' => ['zones' => ['sub_area'], 'cod_sync' => true, 'stores' => [['id' => '10482', 'name' => 'DFH Mirpur — বাড়ি ১২, রোড ৩, মিরপুর ১০'], ['id' => '10483', 'name' => 'DFH Uttara']]],
            ],
            'redx' => [
                'credentials' => ['access_token' => 'eyJdemo.redx.expired'],
                'key_hint' => 'eyJdemo.••••ired', 'store_name' => 'DFH Mirpur', 'usage_label' => 'ব্যাকআপ (সারা দেশ)', 'is_backup' => true,
                'status' => CourierAccountStatus::NeedsReauth, 'last_test_ok' => false, 'last_test_error' => '401 টোকেন মেয়াদোত্তীর্ণ',
                'tested' => now()->subHours(3), 'token_expires_at' => now()->subDays(3),
            ],
            'bdcourier' => [
                'credentials' => ['api_key' => 'bdc_demo_00000093ab'],
                'key_hint' => 'bdc_••••93ab', 'last_test_latency_ms' => 312, 'tested' => now()->subMinutes(2),
                'settings' => ['plan' => ['api_calls' => 3412, 'call_limit' => 5000], 'usage' => [now()->format('Y-m') => 3412]],
            ],
        ];

        $out = [];
        foreach ($rows as $code => $r) {
            $acc = CourierAccount::query()->firstOrNew(['courier' => $code]);
            $tested = $r['tested'];
            unset($r['tested']);
            $acc->fill($r + [
                'status' => CourierAccountStatus::Connected,
                'is_default' => false,
                'is_backup' => false,
                'last_test_ok' => true,
                'last_test_error' => null,
            ]);
            $acc->last_tested_at = $tested;
            if (! $acc->webhook_token_hash && $code !== 'bdcourier') {
                $secret = $acc->rotateWebhookSecret();
                $acc->credentials = ($acc->credentials ?? []) + ['webhook_secret' => $secret];
            }
            $acc->save();
            $out[$code] = $acc;
        }

        return $out;
    }

    private function rules(): void
    {
        if (CourierRoutingRule::query()->exists()) {
            return;
        }
        $rules = [
            [RoutingCondition::Zone, ['zones' => ['inside_dhaka']], RoutingAction::Book, 'pathao', null, 384],
            [RoutingCondition::Zone, ['zones' => ['sub_area']], RoutingAction::Book, 'carrybee', null, 96],
            [RoutingCondition::WeightOrValue, ['weight_grams_gt' => 2000, 'value_minor_gt' => 1000000], RoutingAction::Book, 'steadfast', null, 41],
            [RoutingCondition::SuccessBelow, ['rate_lt' => 50], RoutingAction::AdvanceThenBook, 'steadfast', null, 18],
            [RoutingCondition::Default, [], RoutingAction::Book, 'steadfast', 'redx', 571],
        ];
        foreach ($rules as $i => [$cond, $params, $action, $courier, $backup, $count]) {
            CourierRoutingRule::query()->create([
                'position' => $i + 1, 'condition' => $cond, 'params' => $params, 'action' => $action,
                'courier' => $courier, 'backup_courier' => $backup, 'is_active' => true, 'matched_count' => $count,
            ]);
        }
    }

    private function rates(): void
    {
        $card = [
            'steadfast' => [6000, 10000, 12000, 'প্রতিদিন বিকাল ৪টা', false],
            'pathao' => [6000, 11000, 13000, 'অন-ডিমান্ড', false],
            'carrybee' => [5500, 9000, 11000, 'প্রতিদিন দুপুর ২টা', false],
            'redx' => [6000, 10000, 12000, 'প্রতিদিন', true],
        ];
        foreach ($card as $courier => [$in, $sub, $out, $pickup, $closed]) {
            foreach ([CourierZone::InsideDhaka->value => $in, CourierZone::SubArea->value => $sub, CourierZone::OutsideDhaka->value => $out] as $zone => $charge) {
                CourierRate::query()->updateOrCreate(['courier' => $courier, 'zone' => $zone], [
                    'charge_minor' => $charge, 'cod_fee_bps' => 100, 'pickup_note' => $pickup, 'pickup_closed' => $closed, 'synced_at' => now()->setTime(9, 0)->min(now()),
                ]);
            }
        }
    }

    private function riskChecks(): void
    {
        // [total, delivered, per-courier rows] — a spread over the tiers.
        $profiles = [
            [23, 21, ['steadfast' => [10, 9], 'pathao' => [8, 8], 'redx' => [5, 4]]],
            [17, 12, ['steadfast' => [10, 8], 'pathao' => [5, 3], 'redx' => [2, 1]]],
            [12, 5, ['steadfast' => [6, 3], 'pathao' => [4, 1], 'redx' => [2, 1]]],
            [17, 16, ['steadfast' => [6, 6], 'pathao' => [5, 5], 'carrybee' => [3, 3], 'redx' => [2, 1], 'paperfly' => [1, 1]]],
            [0, 0, []],
            [9, 1, ['steadfast' => [5, 1], 'redx' => [4, 0]]],
        ];
        $contacts = Contact::query()->whereNotNull('phone')->orderBy('created_at')->limit(30)->get();
        foreach ($contacts as $i => $contact) {
            [$total, $delivered, $rows] = $profiles[$i % count($profiles)];
            $couriers = [];
            foreach (['steadfast', 'pathao', 'redx', 'carrybee', 'paperfly', 'ecourier'] as $code) {
                [$t, $d] = $rows[$code] ?? [0, 0];
                $couriers[] = ['courier' => $code, 'name' => CourierCode::from($code)->label(), 'total' => $t, 'delivered' => $d, 'cancelled' => $t - $d, 'rate' => $t ? (int) round($d * 100 / $t) : null];
            }
            $checked = now()->subMinutes(5 + $i * 17);
            CustomerRiskCheck::query()->updateOrCreate(['phone' => $contact->phone, 'provider' => 'bdcourier'], [
                'contact_id' => $contact->id,
                'total_parcels' => $total,
                'delivered_parcels' => $delivered,
                'cancelled_parcels' => $total - $delivered,
                'success_rate' => $total ? (int) round($delivered * 100 / $total) : null,
                'tier' => RiskTier::fromCounts($total, $delivered),
                'couriers' => $couriers,
                'raw' => ['seeded' => true],
                'checked_at' => $checked,
                'expires_at' => $checked->copy()->addHours(24),
            ]);
        }
    }

    /**
     * @param  array<string, CourierAccount>  $accounts
     */
    private function consignments(array $accounts): void
    {
        $orders = Order::query()->whereIn('status', [OrderStatus::Shipped->value, OrderStatus::Delivered->value, OrderStatus::Returned->value])
            ->whereNotIn('id', CourierConsignment::query()->select('order_id'))->get();
        foreach ($orders as $i => $order) {
            $zone = CourierZone::forAddress($order->district, $order->area);
            $code = match ($zone) {
                CourierZone::InsideDhaka => 'pathao',
                CourierZone::SubArea => 'carrybee',
                CourierZone::OutsideDhaka => 'steadfast',
            };
            $acc = $accounts[$code];
            $status = match ($order->status) {
                OrderStatus::Delivered => ConsignmentStatus::Delivered,
                OrderStatus::Returned => ConsignmentStatus::Returned,
                default => [ConsignmentStatus::PickedUp, ConsignmentStatus::InTransit, ConsignmentStatus::OutForDelivery][$i % 3],
            };
            $booked = ($order->shipped_at ?? $order->confirmed_at ?? $order->created_at)->copy()->subHours(3);
            $cid = match ($code) {
                'pathao' => 'DL'.$booked->format('ymd').strtoupper(substr(md5($order->id), 0, 6)),
                'carrybee' => 'CB'.(800000 + $i),
                default => (string) (180000000 + $i),
            };
            $c = CourierConsignment::query()->create([
                'order_id' => $order->id,
                'courier_account_id' => $acc->id,
                'courier' => $code,
                'consignment_id' => $cid,
                'tracking_code' => $code === 'steadfast' ? 'SF'.strtoupper(substr(md5($order->id), 0, 8)) : $cid,
                'invoice' => 'ORD-'.$order->number,
                'status' => $status,
                'raw_status' => $status->value,
                'cod_amount_minor' => $order->payment_status->value === 'paid' ? 0 : (int) $order->total_minor,
                'delivery_charge_minor' => (int) CourierRate::query()->where('courier', $code)->where('zone', $zone->value)->value('charge_minor'),
                'weight_grams' => 500,
                'delivery_type' => 'home',
                'booked_via' => $i % 2 ? 'auto' : 'manual',
                'booked_at' => $booked,
                'delivered_at' => $status === ConsignmentStatus::Delivered ? ($order->delivered_at ?? $booked->copy()->addDays(2)) : null,
                'tracking_url' => CourierCode::from($code)->trackingUrl($cid),
                'last_synced_at' => now()->subMinutes(20),
            ]);
            $steps = [ConsignmentStatus::Booked, ConsignmentStatus::PickedUp, ConsignmentStatus::InTransit];
            if ($status === ConsignmentStatus::OutForDelivery || $status->isFinal()) {
                $steps[] = ConsignmentStatus::OutForDelivery;
            }
            if ($status->isFinal()) {
                $steps[] = $status;
            }
            if ($status === ConsignmentStatus::PickedUp) {
                $steps = [ConsignmentStatus::Booked, ConsignmentStatus::PickedUp];
            }
            foreach ($steps as $n => $s) {
                $c->events()->create([
                    'workspace_id' => $c->workspace_id,
                    'status' => $s, 'raw_status' => $s->value,
                    'source' => $n === 0 ? CourierEventSource::Booking : CourierEventSource::Webhook,
                    'dedupe_key' => 'seed:'.$s->value,
                    'occurred_at' => $booked->copy()->addHours($n * 9),
                ]);
            }
        }
    }
}
