<?php

declare(strict_types=1);

use App\Support\BanglaDigits;
use App\Support\Money;

it('formats poisha as BDT with lakh grouping', function (int $minor, string $locale, string $expected): void {
    expect(Money::format($minor, $locale))->toBe($expected);
})->with([
    [125000, 'bn', '৳১,২৫০'],
    [125000, 'en', '৳1,250'],
    [12500000, 'en', '৳1,25,000'],
    [1250000000, 'en', '৳1,25,00,000'],
    [125050, 'en', '৳1,250.50'],
    [5, 'en', '৳0.05'],
    [-99900, 'bn', '-৳৯৯৯'],
    [0, 'en', '৳0'],
]);

it('can omit the symbol', function (): void {
    expect(Money::format(150000, 'en', symbol: false))->toBe('1,500');
});

it('parses taka input into poisha', function (mixed $input, ?int $expected): void {
    expect(Money::parse($input))->toBe($expected);
})->with([
    ['1250', 125000],
    ['১,২৫০', 125000],
    ['৳১২৫০ টাকা', 125000],
    ['1,250.5 tk', 125050],
    ['Tk. 99.99', 9999],
    ['250 taka', 25000],
    ['BDT 1,00,000', 10000000],
    [1250, 125000],
    [12.5, 1250],
    ['12.345', null],
    ['abc', null],
    ['', null],
    ['-5', null],
    [null, null],
]);

it('converts digits', function (): void {
    expect(BanglaDigits::toBangla('0123456789'))->toBe('০১২৩৪৫৬৭৮৯')
        ->and(BanglaDigits::toLatin('০১৭১২'))->toBe('01712')
        ->and(BanglaDigits::localize('3:12', 'bn'))->toBe('৩:১২')
        ->and(BanglaDigits::localize('৩:১২', 'en'))->toBe('3:12');
});
