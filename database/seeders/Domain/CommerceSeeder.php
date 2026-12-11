<?php

declare(strict_types=1);

namespace Database\Seeders\Domain;

use App\Enums\ActorType;
use App\Enums\DeliveryZoneKind;
use App\Enums\OrderSource;
use App\Enums\OrderStatus;
use App\Enums\PaymentStatus;
use App\Enums\StockMovementReason;
use App\Models\CommerceSetting;
use App\Models\Contact;
use App\Models\DeliveryZone;
use App\Models\Order;
use App\Models\OrderEvent;
use App\Models\Product;
use App\Models\ProductCategory;
use App\Models\ProductImage;
use App\Models\ProductVariant;
use App\Models\StockMovement;
use App\Models\StockWaitlist;
use App\Models\User;
use App\Models\Workspace;
use App\Services\Commerce\DeliveryResolver;
use App\Services\Commerce\ProductRules;
use App\Support\Tenancy\CurrentWorkspace;
use Carbon\CarbonImmutable;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Demo catalog (40 BD fashion products with colour × size variants), zones (৳60 / ৳100 / ৳120 / ৳150),
 * 60 orders over the last 30 days across every status, stock movements and a waitlist. Idempotent.
 */
class CommerceSeeder extends Seeder
{
    private const array COLOURS = [
        'মেরুন' => '#9f1239', 'রয়্যাল নীল' => '#1d4ed8', 'বোতল সবুজ' => '#15803d', 'অফ-হোয়াইট' => '#e7e5e4', 'লাল' => '#dc2626',
        'নীল' => '#2563eb', 'সবুজ' => '#16a34a', 'কালো' => '#111827', 'সাদা' => '#f8fafc', 'নেভি' => '#1e3a8a', 'গোলাপি' => '#db2777',
        'হলুদ' => '#ca8a04', 'ব্রাউন' => '#78350f', 'আকাশি' => '#0ea5e9', 'বেগুনি' => '#7c3aed', 'সোনালি' => '#b45309',
    ];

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
        CommerceSetting::current()->update(['low_stock_threshold' => 5, 'free_delivery_threshold_minor' => 300000, 'stock_rules' => CommerceSetting::DEFAULT_STOCK_RULES]);
        $zones = $this->zones();
        $categories = $this->categories();
        $variants = $this->products($categories);
        // Marker: our seeded orders write sale movements (other domains' demo orders do not).
        if (! StockMovement::query()->whereNotNull('order_id')->exists()) {
            $this->orders($ws, $zones, $variants);
        }
        $this->waitlist($variants);
    }

    /** @return array<string, DeliveryZone> */
    private function zones(): array
    {
        $rows = [
            'inside' => ['kind' => DeliveryZoneKind::InsideDhaka, 'name' => 'ঢাকার ভিতরে', 'description' => 'ঢাকা সিটি কর্পোরেশন (উত্তর ও দক্ষিণ) · ৪১টি থানা', 'charge_minor' => 6000, 'per_kg_minor' => 1500, 'cod_fee_bps' => 0, 'min_days' => 1, 'max_days' => 2, 'position' => 0, 'areas' => []],
            'sub' => ['kind' => DeliveryZoneKind::Area, 'name' => 'সাব-এরিয়া', 'description' => 'সাভার, কেরানীগঞ্জ, গাজীপুর সদর, নারায়ণগঞ্জ সদর', 'charge_minor' => 10000, 'per_kg_minor' => 2000, 'cod_fee_bps' => 100, 'min_days' => 2, 'max_days' => 2, 'position' => 1, 'areas' => ['savar', 'keraniganj', 'ashulia', 'hemayetpur', 'gazipur_sadar', 'tongi', 'narayanganj_sadar', 'fatullah', 'siddhirganj']],
            'ctg' => ['kind' => DeliveryZoneKind::Area, 'name' => 'চট্টগ্রাম সিটি', 'description' => 'চট্টগ্রাম সিটি কর্পোরেশন', 'charge_minor' => 12000, 'per_kg_minor' => 2000, 'cod_fee_bps' => 100, 'min_days' => 2, 'max_days' => 3, 'position' => 2, 'areas' => ['panchlaish', 'kotwali_ctg', 'agrabad', 'halishahar', 'chandgaon', 'pahartali']],
            'outside' => ['kind' => DeliveryZoneKind::OutsideDhaka, 'name' => 'ঢাকার বাইরে', 'description' => 'বাকি সব জেলা (৬১টি)', 'charge_minor' => 12000, 'per_kg_minor' => 2000, 'cod_fee_bps' => 100, 'min_days' => 2, 'max_days' => 4, 'position' => 3, 'areas' => []],
            'remote' => ['kind' => DeliveryZoneKind::Area, 'name' => 'দুর্গম এলাকা', 'description' => 'পার্বত্য চট্টগ্রাম, সুনামগঞ্জের হাওর এলাকা', 'charge_minor' => 15000, 'per_kg_minor' => 3000, 'cod_fee_bps' => 100, 'min_days' => 4, 'max_days' => 6, 'position' => 4, 'areas' => ['rangamati', 'khagrachhari', 'bandarban'], 'is_active' => false],
        ];
        $out = [];
        foreach ($rows as $key => $r) {
            $match = in_array($r['kind'], [DeliveryZoneKind::InsideDhaka, DeliveryZoneKind::OutsideDhaka], true) ? ['kind' => $r['kind']] : ['name' => $r['name']];
            $out[$key] = DeliveryZone::query()->updateOrCreate($match, $r + ['is_active' => true]);
        }

        return $out;
    }

    /** @return array<string, ProductCategory> */
    private function categories(): array
    {
        $out = [];
        foreach ([
            ['শাড়ি', 'Saree', ['sari', 'saree', 'শারি']], ['থ্রি-পিস', 'Three-piece', ['3 piece', 'salwar kameez', 'থ্রিপিস']],
            ['পাঞ্জাবি', 'Panjabi', ['punjabi', 'kurta', 'পাঞ্জাবী']], ['কুর্তি', 'Kurti', ['kurti', 'tops', 'টপস']],
            ['হিজাব', 'Hijab', ['hijab', 'scarf', 'ওড়না']], ['ব্যাগ ও ওয়ালেট', 'Bags & wallets', ['bag', 'wallet', 'পার্স']],
            ['গয়না', 'Jewellery', ['churi', 'jewellery', 'চুড়ি']], ['নকশিকাঁথা', 'Nakshi kantha', ['kantha', 'কাঁথা']],
        ] as $i => [$bn, $en, $syn]) {
            $out[$bn] = ProductCategory::query()->updateOrCreate(['name' => $bn], ['name_en' => $en, 'synonyms' => $syn, 'position' => $i]);
        }

        return $out;
    }

    /**
     * @param  array<string, ProductCategory>  $cats
     * @return list<ProductVariant>
     */
    private function products(array $cats): array
    {
        // [name bn, name en, category, sku base, price ৳, compare ৳|null, colours, sizes|null, stock profile, status]
        $catalog = [
            ['হাতে বোনা জামদানি শাড়ি', 'Handwoven Jamdani Saree', 'শাড়ি', 'JM-SAR-024', 4900, 5500, ['মেরুন', 'রয়্যাল নীল', 'বোতল সবুজ', 'অফ-হোয়াইট'], null, [6, 5, 0, 7], 'active'],
            ['সুতি থ্রি-পিস — ব্লক প্রিন্ট', 'Cotton Three-piece — Block Print', 'থ্রি-পিস', 'TP-COT-112', 1450, 1800, ['নীল', 'লাল', 'সবুজ'], ['M', 'L', 'XL'], [14, 6, 2, 0, 12, 3, 0, 5, 1], 'active'],
            ['পাঞ্জাবি — প্রিমিয়াম সুতি', 'Panjabi — Premium Cotton', 'পাঞ্জাবি', 'PJ-COT-031', 1850, 2200, ['সাদা', 'নেভি'], ['M', 'L', 'XL', 'XXL'], [4, 8, 4, 2, 9, 3, 0, 6], 'active'],
            ['পাঞ্জাবি — সিল্ক এমব্রয়ডারি', 'Panjabi — Silk Embroidery', 'পাঞ্জাবি', 'PJ-SLK-008', 2950, null, ['অফ-হোয়াইট'], ['M', 'L', 'XL', 'XXL'], [0, 0, 0, 0], 'active'],
            ['লেদার হ্যান্ডব্যাগ', 'Leather Handbag', 'ব্যাগ ও ওয়ালেট', 'BG-LTH-015', 1250, 1500, ['কালো', 'ব্রাউন'], null, [12, 10], 'active'],
            ['লেদার ওয়ালেট', 'Leather Wallet', 'ব্যাগ ও ওয়ালেট', 'WL-LTH-004', 950, null, ['কালো', 'ব্রাউন', 'নেভি'], null, [18, 15, 8], 'active'],
            ['কাঠের চুড়ি সেট (১২ পিস)', 'Wooden Bangle Set (12 pcs)', 'গয়না', 'JW-WOD-021', 370, null, ['লাল', 'সবুজ', 'হলুদ', 'নীল', 'সোনালি'], null, [40, 20, 15, 12, 8], 'active'],
            ['লন থ্রি-পিস — পাকিস্তানি', 'Lawn Three-piece — Pakistani', 'থ্রি-পিস', 'TP-LWN-207', 2200, 2600, ['সবুজ', 'গোলাপি'], ['M', 'L', 'XL'], [0, 0, 0, 0, 0, 0], 'active'],
            ['হাতে সেলাই নকশিকাঁথা', 'Hand-stitched Nakshi Kantha', 'নকশিকাঁথা', 'NK-HND-002', 4200, null, ['ডাবল বেড'], null, [2], 'active'],
            ['মসলিন শাড়ি (ড্রাফট)', 'Muslin Saree (draft)', 'শাড়ি', 'MS-SAR-001', 8500, null, ['আকাশি', 'গোলাপি'], null, [3, 3], 'draft'],
            ['কাতান শাড়ি', 'Katan Saree', 'শাড়ি', 'KT-SAR-003', 6800, 7500, ['লাল', 'মেরুন', 'সোনালি'], null, [4, 2, 0], 'active'],
            ['টাঙ্গাইল তাঁতের শাড়ি', 'Tangail Taant Saree', 'শাড়ি', 'TG-SAR-011', 1650, null, ['লাল', 'সবুজ', 'হলুদ', 'নীল'], null, [10, 8, 6, 9], 'active'],
            ['রাজশাহী সিল্ক শাড়ি', 'Rajshahi Silk Saree', 'শাড়ি', 'RS-SAR-007', 5200, 6000, ['মেরুন', 'বেগুনি'], null, [5, 1], 'active'],
            ['মিরপুর কাতান বেনারসি', 'Mirpur Katan Benarasi', 'শাড়ি', 'BN-SAR-015', 9800, 11500, ['লাল', 'মেরুন'], null, [2, 1], 'active'],
            ['হাফ সিল্ক শাড়ি', 'Half Silk Saree', 'শাড়ি', 'HS-SAR-020', 2300, null, ['গোলাপি', 'আকাশি', 'সবুজ'], null, [7, 4, 0], 'active'],
            ['জর্জেট থ্রি-পিস', 'Georgette Three-piece', 'থ্রি-পিস', 'TP-GRG-044', 2650, 3100, ['কালো', 'মেরুন'], ['M', 'L', 'XL'], [5, 3, 1, 4, 2, 0], 'active'],
            ['সুতি থ্রি-পিস — এমব্রয়ডারি', 'Cotton Three-piece — Embroidered', 'থ্রি-পিস', 'TP-EMB-052', 1950, null, ['সাদা', 'আকাশি', 'হলুদ'], ['M', 'L', 'XL'], [6, 6, 3, 4, 5, 2, 3, 2, 0], 'active'],
            ['অরগাঞ্জা থ্রি-পিস', 'Organza Three-piece', 'থ্রি-পিস', 'TP-ORG-060', 3400, 3900, ['গোলাপি', 'বেগুনি'], ['M', 'L'], [3, 2, 2, 1], 'active'],
            ['আনস্টিচড থ্রি-পিস', 'Unstitched Three-piece', 'থ্রি-পিস', 'TP-UNS-071', 1350, null, ['লাল', 'নীল', 'সবুজ', 'কালো'], null, [15, 12, 9, 11], 'active'],
            ['ঈদ স্পেশাল থ্রি-পিস', 'Eid Special Three-piece', 'থ্রি-পিস', 'TP-EID-080', 2850, 3300, ['মেরুন', 'সোনালি'], ['M', 'L', 'XL'], [4, 5, 2, 0, 3, 1], 'active'],
            ['পাঞ্জাবি — লিনেন', 'Panjabi — Linen', 'পাঞ্জাবি', 'PJ-LIN-040', 2100, null, ['আকাশি', 'ব্রাউন', 'সাদা'], ['M', 'L', 'XL'], [5, 7, 3, 2, 4, 1, 6, 6, 2], 'active'],
            ['পাঞ্জাবি — খাদি', 'Panjabi — Khadi', 'পাঞ্জাবি', 'PJ-KHD-045', 1650, 1900, ['হলুদ', 'সাদা'], ['M', 'L', 'XL'], [6, 4, 2, 5, 3, 1], 'active'],
            ['কাবলি সেট', 'Kabli Set', 'পাঞ্জাবি', 'PJ-KBL-050', 2450, null, ['কালো', 'নেভি', 'সাদা'], ['M', 'L', 'XL'], [3, 4, 2, 2, 3, 0, 4, 3, 1], 'active'],
            ['বাচ্চাদের পাঞ্জাবি', 'Kids Panjabi', 'পাঞ্জাবি', 'PJ-KID-055', 950, null, ['সাদা', 'নীল', 'হলুদ'], ['2-3Y', '4-5Y', '6-7Y'], [8, 6, 5, 4, 7, 3, 2, 3, 0], 'active'],
            ['ফতুয়া — সুতি', 'Fatua — Cotton', 'পাঞ্জাবি', 'FT-COT-060', 750, null, ['নীল', 'সবুজ', 'কালো'], ['M', 'L', 'XL'], [10, 8, 4, 7, 6, 2, 9, 5, 3], 'active'],
            ['কুর্তি — সুতি প্রিন্ট', 'Kurti — Cotton Print', 'কুর্তি', 'KR-COT-010', 890, 1100, ['নীল', 'গোলাপি', 'হলুদ'], ['M', 'L', 'XL'], [9, 7, 3, 6, 5, 2, 4, 3, 1], 'active'],
            ['কুর্তি — রেয়ন', 'Kurti — Rayon', 'কুর্তি', 'KR-RYN-015', 1150, null, ['কালো', 'মেরুন'], ['M', 'L', 'XL'], [5, 4, 2, 3, 2, 0], 'active'],
            ['কুর্তি — চিকেনকারি', 'Kurti — Chikankari', 'কুর্তি', 'KR-CHK-022', 1650, 1950, ['সাদা', 'আকাশি'], ['M', 'L', 'XL'], [4, 3, 1, 2, 2, 0], 'active'],
            ['টপস — জর্জেট', 'Top — Georgette', 'কুর্তি', 'KR-GRG-030', 990, null, ['কালো', 'গোলাপি', 'সাদা'], ['S', 'M', 'L'], [6, 5, 3, 4, 4, 2, 5, 3, 2], 'active'],
            ['লং কুর্তি — লিনেন', 'Long Kurti — Linen', 'কুর্তি', 'KR-LIN-035', 1450, null, ['ব্রাউন', 'সবুজ'], ['M', 'L', 'XL'], [3, 3, 1, 2, 2, 1], 'active'],
            ['জার্সি হিজাব', 'Jersey Hijab', 'হিজাব', 'HJ-JRS-001', 350, null, ['কালো', 'নেভি', 'গোলাপি', 'ব্রাউন', 'সাদা'], null, [30, 22, 18, 12, 9], 'active'],
            ['শিফন হিজাব', 'Chiffon Hijab', 'হিজাব', 'HJ-CHF-002', 420, null, ['বেগুনি', 'আকাশি', 'কালো'], null, [14, 10, 20], 'active'],
            ['আরবিয়ান হিজাব সেট', 'Arabian Hijab Set', 'হিজাব', 'HJ-ARB-005', 650, 800, ['কালো', 'মেরুন'], null, [8, 0], 'active'],
            ['আন্ডারক্যাপ (৩ পিস)', 'Undercap (3 pcs)', 'হিজাব', 'HJ-CAP-008', 250, null, ['কালো', 'সাদা'], null, [40, 25], 'active'],
            ['পাটের হ্যান্ডব্যাগ', 'Jute Handbag', 'ব্যাগ ও ওয়ালেট', 'HB-JUT-002', 450, null, ['ব্রাউন', 'সোনালি'], null, [20, 11], 'active'],
            ['লেদার বেল্ট', 'Leather Belt', 'ব্যাগ ও ওয়ালেট', 'BL-LTH-009', 650, null, ['কালো', 'ব্রাউন'], null, [16, 12], 'active'],
            ['ক্লাচ ব্যাগ — পার্টি', 'Party Clutch', 'ব্যাগ ও ওয়ালেট', 'BG-CLT-020', 1100, 1350, ['সোনালি', 'কালো'], null, [4, 3], 'active'],
            ['কাঠের কানের দুল', 'Wooden Earrings', 'গয়না', 'JW-WOD-030', 120, null, ['লাল', 'কালো', 'সবুজ'], null, [30, 25, 20], 'active'],
            ['অক্সিডাইজড ঝুমকা', 'Oxidised Jhumka', 'গয়না', 'JW-OXD-033', 280, null, ['সোনালি'], null, [18], 'active'],
            ['নকশিকাঁথা — সিঙ্গেল', 'Nakshi Kantha — Single', 'নকশিকাঁথা', 'NK-SGL-004', 2600, null, ['লাল', 'নীল'], null, [1, 0], 'archived'],
        ];

        $all = [];
        foreach ($catalog as $idx => [$bn, $en, $cat, $sku, $price, $compare, $colours, $sizes, $stock, $status]) {
            $optionNames = $sizes ? ['রং', 'সাইজ'] : (count($colours) > 1 || ! str_contains($colours[0], 'বেড') ? ['রং'] : ['সাইজ']);
            $product = Product::query()->updateOrCreate(['sku' => $sku], [
                'name' => $bn, 'name_en' => $en, 'category_id' => $cats[$cat]->id, 'category' => $cat,
                'description' => "{$bn} — আরামদায়ক ও টেকসই। ঢাকায় ১-২ দিনে, ঢাকার বাইরে ২-৪ দিনে ক্যাশ অন ডেলিভারি। ছবির সাথে রং সামান্য ভিন্ন হতে পারে; সাইজ না মিললে ৩ দিনের মধ্যে এক্সচেঞ্জ করা যাবে।",
                'status' => $status, 'tags' => array_values(array_filter([$cat, $cats[$cat]->synonyms[0] ?? null, $idx % 3 === 0 ? 'ঈদ' : null])),
                'option_names' => $optionNames, 'cost_price_minor' => (int) round($price * 0.65) * 100,
                'min_price_minor' => (int) round($price * 0.92) * 100, 'ai_negotiation' => $idx % 4 === 0,
                'hide_when_sold_out' => false, 'low_stock_alert' => true, 'position' => $idx,
                'ai_facts' => [
                    ['label' => 'কাপড়', 'value' => str_contains($bn, 'সিল্ক') ? 'সিল্ক' : (str_contains($bn, 'লেদার') ? 'আসল চামড়া' : 'সুতি')],
                    ['label' => 'যত্ন', 'value' => 'প্রথমবার ড্রাই ওয়াশ, পরে হালকা হাতে ধোয়া'],
                    ['label' => 'ডেলিভারি সময়', 'value' => 'ঢাকায় ১-২ দিন, বাইরে ২-৪ দিন'],
                    ...($idx % 5 === 0 ? [] : [['label' => 'রিটার্ন নীতি', 'value' => '৩ দিনের মধ্যে এক্সচেঞ্জ']]),
                ],
                'created_at' => now()->subDays(60 - $idx),
            ]);
            $combos = [];
            foreach ($colours as $c) {
                foreach ($sizes ?? [null] as $s) {
                    $combos[] = array_filter(['রং' => $optionNames === ['সাইজ'] ? null : $c, 'সাইজ' => $s ?? ($optionNames === ['সাইজ'] ? $c : null)]);
                }
            }
            $keep = [];
            foreach ($combos as $i => $opts) {
                $vsku = $sku.'-'.strtoupper(substr(md5(implode('|', $opts)), 0, 2)).($opts['সাইজ'] ?? '' ? '-'.preg_replace('/[^A-Z0-9]/', '', strtoupper((string) $opts['সাইজ'])) : '');
                $qty = $stock[$i] ?? 3;
                $v = ProductVariant::query()->withTrashed()->firstOrNew(['sku' => $vsku]);
                // Re-runs keep live stock/reservations (orders and adjustments change them).
                if (! $v->exists) {
                    $v->fill(['stock_qty' => $qty, 'reserved_qty' => 0]);
                }
                $v->fill([
                    'product_id' => $product->id, 'title' => ProductRules::variantTitle($optionNames, $opts), 'options' => $opts,
                    'price_minor' => ($price + (($opts['সাইজ'] ?? '') === 'XXL' ? 100 : 0)) * 100, 'compare_at_price_minor' => $compare ? $compare * 100 : null,
                    'track_stock' => true, 'is_active' => true, 'is_default' => $i === 0, 'position' => $i, 'deleted_at' => null,
                ])->save();
                $keep[] = $v->id;
                $all[] = $v;
                if (! StockMovement::query()->where('variant_id', $v->id)->exists()) {
                    StockMovement::query()->create(['product_id' => $product->id, 'variant_id' => $v->id, 'reason' => StockMovementReason::Initial, 'delta' => $qty + 5,
                        'on_hand_after' => $qty + 5, 'reserved_after' => 0, 'actor_type' => ActorType::System, 'created_at' => now()->subDays(35)]);
                }
            }
            ProductVariant::query()->where('product_id', $product->id)->whereNotIn('id', $keep)->delete();
            if (! ProductImage::query()->where('product_id', $product->id)->exists()) {
                foreach (array_slice($colours, 0, $idx % 7 === 5 ? 1 : 4) as $p => $c) {
                    ProductImage::query()->create(['product_id' => $product->id, 'url' => $this->svg($c, $idx), 'alt' => "{$bn} — {$c}", 'position' => $p]);
                }
            }
        }

        return $all;
    }

    /**
     * @param  array<string, DeliveryZone>  $zones
     * @param  list<ProductVariant>  $variants
     */
    private function orders(Workspace $ws, array $zones, array $variants): void
    {
        $owner = User::query()->where('email', 'owner@demo.test')->first();
        $people = [
            ['রাকিব হাসান', '01712345678', 'বাসা ৪৫/বি, রোড ১২, ধানমন্ডি', 'dhaka', 'dhanmondi'], ['নুসরাত জাহান', '01819224466', 'ফ্ল্যাট ৬এ, সেক্টর ৭, উত্তরা', 'dhaka', 'uttara'],
            ['তানভীর আহমেদ', '01556781203', 'হাউস ১২, রোড ৩, বনানী', 'dhaka', 'banani'], ['সাবরিনা ইসলাম', '01911450987', 'হেমায়েতপুর বাসস্ট্যান্ডের পাশে, সাভার', 'dhaka', 'hemayetpur'],
            ['মাহমুদুল হক', '01611903355', 'বাসা ১২, রোড ৫, কাজীপাড়া বাজার, রংপুর সদর', 'rangpur', 'rangpur_sadar'], ['ফারজানা রহমান', '01722118844', 'আগ্রাবাদ সি/এ, চট্টগ্রাম', 'chattogram', 'agrabad'],
            ['আরিফ চৌধুরী', '01833672901', '৩২ লেক সার্কাস, কলাবাগান', 'dhaka', 'dhanmondi'], ['শারমিন আক্তার', '01517339021', 'জিন্দাবাজার, সিলেট', 'sylhet', 'sylhet_sadar'],
            ['ইমরান হোসেন', '01788450012', 'পাঁচলাইশ, চট্টগ্রাম', 'chattogram', 'panchlaish'], ['মিতু দাস', '01300118273', 'মিরপুর ১০, ব্লক সি', 'dhaka', 'mirpur'],
            ['জাকির হোসেন', '01715667788', 'সাহেব বাজার, রাজশাহী', 'rajshahi', 'rajshahi_sadar'], ['রুমানা পারভীন', '01977001122', 'টঙ্গী বাজার, গাজীপুর', 'gazipur', 'tongi'],
            ['সাকিব খান', '01688112233', 'খুলনা সদর, খুলনা', 'khulna', 'khulna_sadar'], ['নাদিয়া সুলতানা', '01399887766', 'বসুন্ধরা আর/এ, ব্লক ডি', 'dhaka', 'bashundhara'],
            ['হাসান মাহমুদ', '01744556677', 'কুমিল্লা সদর, কান্দিরপাড়', 'cumilla', null],
        ];
        $statuses = array_merge(
            array_fill(0, 12, OrderStatus::Draft), array_fill(0, 8, OrderStatus::Confirmed), array_fill(0, 6, OrderStatus::Packed),
            array_fill(0, 12, OrderStatus::Shipped), array_fill(0, 14, OrderStatus::Delivered), array_fill(0, 4, OrderStatus::Returned), array_fill(0, 4, OrderStatus::Cancelled),
        );
        $sources = [OrderSource::Messenger, OrderSource::Messenger, OrderSource::Whatsapp, OrderSource::Instagram, OrderSource::Ai, OrderSource::Manual, OrderSource::Comment];
        $resolver = app(DeliveryResolver::class);
        $sellable = array_values(array_filter($variants, fn ($v) => $v->stock_qty > 3));
        mt_srand(42);
        foreach ($statuses as $n => $status) {
            [$name, $phone, $addr, $district, $area] = $people[$n % count($people)];
            $created = CarbonImmutable::now()->subMinutes($n < 6 ? 20 + $n * 70 : $n * 700 + mt_rand(0, 600));
            $contact = Contact::query()->firstOrCreate(['phone' => '+88'.$phone], ['display_name' => $name, 'address' => $addr, 'district' => $district, 'area' => $area]);
            $lines = [];
            foreach ((array) array_rand($sellable, mt_rand(1, 3) === 3 ? 2 : 1) as $k) {
                $v = $sellable[$k]->loadMissing('product');
                $qty = mt_rand(1, 10) > 8 ? 2 : 1;
                $lines[] = ['product_id' => $v->product_id, 'variant_id' => $v->id, 'product_name' => $v->product->name, 'variant_title' => $v->title, 'sku' => $v->sku,
                    'image_url' => null, 'unit_price_minor' => $v->price_minor, 'quantity' => $qty, 'line_total_minor' => $v->price_minor * $qty];
            }
            $subtotal = array_sum(array_column($lines, 'line_total_minor'));
            $zone = $resolver->resolve($district, $area);
            $charge = $zone->charge_minor ?? 12000;
            $source = $sources[$n % count($sources)];
            $at = fn (int $h) => $created->addHours($h);
            $order = Order::query()->create([
                'number' => $ws->nextSequence('order'), 'status' => $status, 'source' => $source,
                'payment_status' => $status === OrderStatus::Delivered ? PaymentStatus::Paid : ($status === OrderStatus::Returned ? PaymentStatus::Unpaid : PaymentStatus::Unpaid),
                'contact_id' => $contact->id, 'customer_name' => $name, 'customer_phone' => '+88'.$phone, 'shipping_address' => $addr, 'district' => $district, 'area' => $area,
                'delivery_zone_id' => $zone?->id, 'subtotal_minor' => $subtotal, 'delivery_charge_minor' => $charge, 'discount_minor' => 0, 'total_minor' => $subtotal + $charge,
                'note' => $n % 9 === 0 ? 'সন্ধ্যার পর কল দিয়ে ডেলিভারি দিন' : null, 'internal_note' => $n % 11 === 0 ? 'গিফট র‍্যাপ করে দিতে হবে' : null,
                'created_by_type' => $source === OrderSource::Ai || ($source !== OrderSource::Manual && $n % 2 === 0) ? ActorType::Ai : ActorType::User,
                'created_by_user_id' => $source === OrderSource::Manual ? $owner?->id : null,
                'confirmation_method' => $status === OrderStatus::Draft ? null : ($n % 5 === 0 ? 'call' : 'button'),
                'confirmation_requested_at' => $created->addMinutes(2),
                'confirmed_at' => $status !== OrderStatus::Draft ? $at(1) : null,
                'packed_at' => in_array($status, [OrderStatus::Packed, OrderStatus::Shipped, OrderStatus::Delivered, OrderStatus::Returned], true) ? $at(5) : null,
                'shipped_at' => in_array($status, [OrderStatus::Shipped, OrderStatus::Delivered, OrderStatus::Returned], true) ? $at(20) : null,
                'delivered_at' => in_array($status, [OrderStatus::Delivered, OrderStatus::Returned], true) ? $at(50) : null,
                'returned_at' => $status === OrderStatus::Returned ? $at(70) : null,
                'cancelled_at' => $status === OrderStatus::Cancelled ? $at(3) : null,
                'cancel_reason' => $status === OrderStatus::Cancelled ? 'কাস্টমার ফোন ধরেননি' : null,
                'created_at' => $created, 'updated_at' => $created,
            ]);
            foreach ($lines as $l) {
                $order->items()->create($l + ['created_at' => $created]);
            }
            $path = [OrderStatus::Draft];
            foreach ([OrderStatus::Confirmed, OrderStatus::Packed, OrderStatus::Shipped, OrderStatus::Delivered] as $s) {
                if ($status === OrderStatus::Cancelled || $status === OrderStatus::Draft) {
                    break;
                }
                $path[] = $s;
                if ($s === $status) {
                    break;
                }
            }
            if (in_array($status, [OrderStatus::Cancelled, OrderStatus::Returned], true)) {
                $path[] = $status;
            }
            $prev = null;
            foreach ($path as $h => $s) {
                OrderEvent::query()->create(['order_id' => $order->id, 'from_status' => $prev, 'to_status' => $s,
                    'actor_type' => $h === 0 ? $order->created_by_type : ($s === OrderStatus::Confirmed && $order->confirmation_method === 'button' ? ActorType::System : ActorType::User),
                    'actor_user_id' => $h === 0 || ($s === OrderStatus::Confirmed && $order->confirmation_method === 'button') ? $order->created_by_user_id : $owner?->id,
                    'note' => $h === 0 && $order->created_by_type === ActorType::Ai ? 'ai_draft' : ($s === OrderStatus::Confirmed ? 'confirmed_via_'.$order->confirmation_method : ($s === OrderStatus::Cancelled ? $order->cancel_reason : null)),
                    'created_at' => $at([0, 1, 5, 20, 50][$h] ?? 70)]);
                $prev = $s;
            }
            // Stock effects as if the lifecycle ran.
            foreach ($lines as $l) {
                $v = ProductVariant::query()->find($l['variant_id']);
                if (in_array($status, [OrderStatus::Confirmed, OrderStatus::Packed], true)) {
                    $v->increment('reserved_qty', $l['quantity']);
                    StockMovement::query()->create(['product_id' => $v->product_id, 'variant_id' => $v->id, 'order_id' => $order->id, 'reason' => StockMovementReason::Reserved, 'reserved_delta' => $l['quantity'], 'on_hand_after' => $v->stock_qty, 'reserved_after' => $v->reserved_qty, 'actor_type' => ActorType::System, 'created_at' => $at(1)]);
                } elseif (in_array($status, [OrderStatus::Shipped, OrderStatus::Delivered], true)) {
                    StockMovement::query()->create(['product_id' => $v->product_id, 'variant_id' => $v->id, 'order_id' => $order->id, 'reason' => StockMovementReason::Sale, 'delta' => -$l['quantity'], 'on_hand_after' => $v->stock_qty, 'reserved_after' => $v->reserved_qty, 'actor_type' => ActorType::System, 'created_at' => $at(20)]);
                } elseif ($status === OrderStatus::Returned) {
                    StockMovement::query()->create(['product_id' => $v->product_id, 'variant_id' => $v->id, 'order_id' => $order->id, 'reason' => StockMovementReason::Return, 'delta' => $l['quantity'], 'on_hand_after' => $v->stock_qty, 'reserved_after' => $v->reserved_qty, 'actor_type' => ActorType::User, 'actor_user_id' => $owner?->id, 'created_at' => $at(70)]);
                }
            }
        }
        // A few manual movements for the log.
        foreach ([[StockMovementReason::Restock, 24, 'সাপ্লায়ার: নারায়ণগঞ্জ · চালান #CH-2291'], [StockMovementReason::Damage, -1, 'ধোয়ার সময় রং উঠে গেছে'], [StockMovementReason::Correction, 2, 'মাসিক গণনা']] as $i => [$reason, $delta, $note]) {
            $v = $variants[($i * 7 + 3) % count($variants)];
            StockMovement::query()->create(['product_id' => $v->product_id, 'variant_id' => $v->id, 'reason' => $reason, 'delta' => $delta, 'on_hand_after' => $v->stock_qty, 'reserved_after' => $v->reserved_qty, 'note' => $note, 'actor_type' => ActorType::User, 'actor_user_id' => $owner?->id, 'created_at' => now()->subHours(3 + $i * 2)]);
        }
    }

    /** @param  list<ProductVariant>  $variants */
    private function waitlist(array $variants): void
    {
        if (StockWaitlist::query()->exists()) {
            return;
        }
        $out = array_values(array_filter($variants, fn ($v) => $v->stock_qty === 0));
        $contacts = Contact::query()->limit(15)->pluck('id')->all();
        foreach (array_slice($out, 0, 3) as $i => $v) {
            foreach (range(1, [23, 15, 9][$i]) as $k) {
                StockWaitlist::query()->create(['product_id' => $v->product_id, 'variant_id' => $v->id, 'contact_id' => $contacts[$k % max(1, count($contacts))] ?? null, 'created_at' => now()->subHours($k * 5)]);
            }
        }
    }

    /** Tinted placeholder (data URI SVG) with an image glyph, like the Figma thumbnails. */
    private function svg(string $colour, int $seed): string
    {
        $fill = self::COLOURS[$colour] ?? ['#dc2626', '#2563eb', '#16a34a', '#ca8a04', '#7c3aed', '#0891b2'][$seed % 6];
        $svg = '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600"><rect width="600" height="600" fill="'.$fill.'" opacity="0.14"/>'
            .'<g fill="none" stroke="'.$fill.'" stroke-width="18" stroke-linecap="round" stroke-linejoin="round" transform="translate(210 210)"><rect x="0" y="0" width="180" height="180" rx="24"/><circle cx="60" cy="60" r="18"/><path d="M180 120 130 70 20 180"/></g></svg>';

        return 'data:image/svg+xml;base64,'.base64_encode($svg);
    }
}
