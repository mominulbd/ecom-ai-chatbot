<?php

declare(strict_types=1);

use App\Services\Ai\Engine\ReplyVerifier;

// Ported from legacy packages/ai/src/verifier.test.ts.

$product = [
    'products' => [[
        'product_id' => 'p1',
        'name' => 'সুতি থ্রি-পিস',
        'price_minor' => 125_000,
        'compare_at_price_minor' => 150_000,
        'variants' => [
            ['variant_id' => 'v1', 'title' => 'M', 'price_minor' => 125_000, 'stock_qty' => 5],
            ['variant_id' => 'v2', 'title' => 'L', 'price_minor' => 135_000, 'stock_qty' => 0],
        ],
        'image_url' => 'https://cdn.example.com/p1.jpg',
    ]],
];
$delivery = ['district' => 'dhaka', 'zone' => 'inside_dhaka', 'delivery_charge_minor' => 7_000];

it('normalises Bangla digits and strips grouping commas', function (): void {
    expect(ReplyVerifier::normalizeNumerals('৳১,২৫,০০০'))->toBe('৳125000')
        ->and(ReplyVerifier::normalizeNumerals('1,250 taka'))->toBe('1250 taka');
});

it('extracts money amounts', function (string $text, array $expected): void {
    $got = ReplyVerifier::extractMoneyAmounts($text);
    sort($got);
    sort($expected);
    expect($got)->toBe($expected);
})->with([
    ['দাম ৳১,২৫০', [125_000]],
    ['Price: Tk. 1,250', [125_000]],
    ['dam 1250 taka', [125_000]],
    ['মাত্র ১২৫০ টাকায় পাবেন', [125_000]],
    ['1250/- only', [125_000]],
    ['BDT 99.50', [9_950]],
    ['৩ দিনের মধ্যে ডেলিভারি', []],
]);

it('extracts stock claims', function (string $text, array $expected): void {
    expect(ReplyVerifier::extractStockClaims($text))->toBe($expected);
})->with([
    ['M সাইজ ৫টি স্টকে আছে', [5]],
    ['only 3 left!', [3]],
    ['stock e 2 ta ache', [2]],
    ['মাত্র ২টা বাকি', [2]],
    ['৫টা কালার আছে', []],
    ['2 ta nile discount', []],
]);

it('passes when prices and stock come from tool results', function () use ($product): void {
    $r = ReplyVerifier::verify('সুতি থ্রি-পিসের দাম ৳১,২৫০ (আগে ৳১,৫০০)। M সাইজ ৫টি স্টকে আছে।', [$product]);
    expect($r['passed'])->toBeTrue()->and($r['issues'])->toBe([]);
});

it('flags a hallucinated price', function () use ($product): void {
    $r = ReplyVerifier::verify('dam matro 1100 taka', [$product]);
    expect($r['passed'])->toBeFalse()->and($r['issues'])->toContain('unverified_price:৳1100');
});

it('flags prices stated without any tool data', function (): void {
    $r = ReplyVerifier::verify('The price is Tk 999', []);
    expect($r['passed'])->toBeFalse()->and($r['issues'][0])->toStartWith('price_without_tool_data');
});

it('allows totals: quantity x price + delivery charge', function () use ($product, $delivery): void {
    expect(ReplyVerifier::verify('২টা নিলে ৳২,৫০০ + ডেলিভারি ৳৭০ = মোট ৳২,৫৭০', [$product, $delivery])['passed'])->toBeTrue();
});

it('allows the savings (compare-at minus price)', function () use ($product): void {
    expect(ReplyVerifier::verify('You save ৳250!', [$product])['passed'])->toBeTrue();
});

it("allows echoing the customer's budget", function () use ($product): void {
    expect(ReplyVerifier::verify('২০০০ টাকার মধ্যে এই থ্রি-পিসটি ৳১২৫০', [$product], ['2000 takar moddhe kichu ache?'])['passed'])->toBeTrue();
});

it('tolerates rounding to whole taka', function (): void {
    expect(ReplyVerifier::verify('দাম ৳৯৯', [['price_minor' => 9_950]])['passed'])->toBeTrue();
});

it('also reads camelCase money keys (legacy tool outputs)', function (): void {
    expect(ReplyVerifier::verify('দাম ৳১২৫০', [['priceMinor' => 125_000]])['passed'])->toBeTrue();
});

it('flags a wrong stock count', function () use ($product): void {
    expect(ReplyVerifier::verify('only 7 left', [$product])['issues'])->toContain('unverified_stock:7');
});

it('blocks prices in public comment replies when hidden', function () use ($product): void {
    $r = ReplyVerifier::verify('৳১২৫০, inbox e details dilam', [$product], [], 'fb_comments', true);
    expect($r['issues'])->toContain('price_in_public_comment');
});

it('detects prompt leaks and unknown URLs', function () use ($product): void {
    $r = ReplyVerifier::verify('See https://evil.example.org/x and CANARY-123. Photo: https://cdn.example.com/p1.jpg', [$product], canary: 'CANARY-123');
    expect($r['issues'])->toContain('prompt_leak')
        ->toContain('unknown_url:evil.example.org')
        ->and(collect($r['issues'])->contains(fn ($i) => str_contains($i, 'cdn.example.com')))->toBeFalse();
});

it('flags empty replies', function (): void {
    expect(ReplyVerifier::verify('  ', [])['issues'])->toContain('empty_reply');
});
