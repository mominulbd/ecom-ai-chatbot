<?php

declare(strict_types=1);

use App\Support\Phone;

it('normalizes BD mobile numbers to E.164', function (?string $input, ?string $expected): void {
    expect(Phone::normalizeBd($input))->toBe($expected);
})->with([
    ['01712345678', '+8801712345678'],
    ['01712-345678', '+8801712345678'],
    ['+880 1712 345678', '+8801712345678'],
    ['8801712345678', '+8801712345678'],
    ['008801712345678', '+8801712345678'],
    ['1712345678', '+8801712345678'],
    ['০১৭১২৩৪৫৬৭৮', '+8801712345678'],
    ['01312345678', '+8801312345678'],
    ['01212345678', null],
    ['0171234567', null],
    ['+14155552671', null],
    ['hello', null],
    [null, null],
]);

it('returns the local display form', function (): void {
    expect(Phone::toLocal('+8801712345678'))->toBe('01712345678')
        ->and(Phone::isValidBd('01912345678'))->toBeTrue()
        ->and(Phone::isValidBd('123'))->toBeFalse();
});
