<?php

declare(strict_types=1);

use App\Services\Ai\Engine\BdDistricts;
use App\Services\Ai\Engine\Escalation;
use App\Services\Ai\Engine\LanguageDetector;
use App\Services\Ai\Engine\PlaybookConfig;
use App\Services\Ai\Engine\TextChunker;
use App\Services\Ai\Engine\WorkingHours;
use Carbon\CarbonImmutable;

// Ported from legacy packages/ai/src/{language,escalation}.test.ts.

it('detects the script / register', function (string $text, string $expected): void {
    expect(LanguageDetector::detect($text)['language'])->toBe($expected);
})->with([
    ['এটার দাম কত?', 'bn'],
    ['আমি একটা order দিতে চাই', 'bn'],
    ['ঢাকার ভিতরে ডেলিভারি চার্জ কত টাকা?', 'bn'],
    ['eta koto taka?', 'banglish'],
    ['vai delivery charge koto?', 'banglish'],
    ['apu ei dress ta ki available ache?', 'banglish'],
    ['ami 2 ta nibo, kivabe order korbo', 'banglish'],
    ['What is the price of this?', 'en'],
    ['Hello, is this still available?', 'en'],
    ['Can you send me the size chart please', 'en'],
]);

it('returns null for text without letters', function (): void {
    expect(LanguageDetector::detect('৳১২০০ 👍')['language'])->toBeNull()
        ->and(LanguageDetector::detect('')['language'])->toBeNull();
});

it('flags roughly balanced Bangla + Latin as mixed', function (): void {
    expect(LanguageDetector::detect('vai amar order ta kobe pabo? ঠিকানা মিরপুর')['language'])->toBe('mixed');
});

it('ignores URLs and mentions', function (): void {
    expect(LanguageDetector::detect('https://example.com/product/very-long-english-slug দাম কত')['language'])->toBe('bn');
});

it('mirrors the latest customer message on auto and honours a fixed setting', function (): void {
    expect(LanguageDetector::resolve('auto', ['দাম কত?', 'koto din lagbe?'])['register'])->toBe('banglish')
        ->and(LanguageDetector::resolve('auto', ["What's the price?", '👍'])['register'])->toBe('en')
        ->and(LanguageDetector::resolve('auto', ['😊'])['register'])->toBe('bn');

    $r = LanguageDetector::resolve('en', ['দাম কত?']);
    expect($r['register'])->toBe('en')->and($r['detected'])->toBe('bn');
});

it('detects explicit human requests', function (string $text): void {
    expect(Escalation::isExplicitHumanRequest($text))->toBeTrue();
})->with(['agent', 'manusher sathe kotha bolte chai', 'মানুষের সাথে কথা বলতে চাই', 'I want to talk to a person', 'admin er sathe kotha bolbo', 'please call me']);

it('does not treat ordinary questions as human requests, and uses workspace keywords', function (): void {
    expect(Escalation::isExplicitHumanRequest('eta koto taka?'))->toBeFalse()
        ->and(Escalation::isExplicitHumanRequest('ম্যানেজার দরকার', ['ম্যানেজার']))->toBeTrue();
});

it('detects refunds and complaints but not policy questions', function (string $text): void {
    expect(Escalation::isRefundOrComplaint($text))->toBeTrue();
})->with(['refund chai', 'টাকা ফেরত দিন', 'product ta damaged', 'ভুল প্রোডাক্ট পাঠিয়েছেন', 'order dilam ekhono pai nai']);

it('ignores return policy questions', function (): void {
    expect(Escalation::isRefundOrComplaint('return policy ki?'))->toBeFalse();
});

it('detects angry customers', function (): void {
    expect(Escalation::isAngry('ফালতু সার্ভিস, মেজাজ খারাপ'))->toBeTrue()
        ->and(Escalation::isAngry('WHERE IS MY ORDER ALREADY'))->toBeTrue()
        ->and(Escalation::isAngry('lal ta ache?'))->toBeFalse();
});

it('counts repeated questions that were already answered', function (): void {
    expect(Escalation::repeatedQuestionCount([
        ['role' => 'customer', 'text' => 'delivery charge koto dhaka te?'],
        ['role' => 'ai', 'text' => '৳৭০'],
        ['role' => 'customer', 'text' => 'dhaka te delivery charge koto?'],
    ]))->toBe(1)->and(Escalation::repeatedQuestionCount([
        ['role' => 'customer', 'text' => 'price koto?'],
        ['role' => 'customer', 'text' => 'price koto?'],
    ]))->toBe(0);
});

it('runs the pre-turn escalation rules in order', function (): void {
    expect(Escalation::preTurn([['role' => 'customer', 'text' => 'agent please']], ['escalation' => 'autonomous'])['reason'])->toBe('explicit_human_request')
        ->and(Escalation::preTurn([['role' => 'customer', 'text' => 'lal ta ache?']])['handoff'])->toBeFalse()
        ->and(Escalation::preTurn([['role' => 'customer', 'text' => 'ফালতু!!!']])['reason'])->toBe('angry_customer')
        ->and(Escalation::preTurn([['role' => 'customer', 'text' => 'ফালতু!!!']], ['handoff_on_angry' => false])['handoff'])->toBeFalse()
        ->and(Escalation::preTurn([
            ['role' => 'customer', 'text' => 'size chart ase?'], ['role' => 'ai', 'text' => '...', 'failed' => true],
            ['role' => 'customer', 'text' => 'cotton naki?'], ['role' => 'ai', 'text' => '...', 'failed' => true],
            ['role' => 'customer', 'text' => 'color koyta?'],
        ])['reason'])->toBe('repeated_failure');
});

it('maps escalation levels to confidence thresholds', function (): void {
    expect(Escalation::confidenceThreshold('cautious'))->toBe(0.75)
        ->and(Escalation::confidenceThreshold('balanced'))->toBe(0.6)
        ->and(Escalation::confidenceThreshold('autonomous'))->toBe(0.45);
});

it('resolves districts from free text', function (string $text, ?string $code): void {
    expect(BdDistricts::resolve($text)['code'] ?? null)->toBe($code);
})->with([
    ['Mirpur 10, Dhaka', 'dhaka'],
    ['উত্তরা', 'dhaka'],
    ['চট্টগ্রাম সদর', 'chattogram'],
    ['ctg', 'chattogram'],
    ['comilla', 'cumilla'],
    ['Sylhett', 'sylhet'],
    ['moon', null],
]);

it('matches playbook keywords tolerant of case and Bangla digits', function (): void {
    expect(PlaybookConfig::matchesKeywords('Dam KOTO?', ['dam']))->toBeTrue()
        ->and(PlaybookConfig::matchesKeywords('কোড ১২৩', ['123']))->toBeTrue()
        ->and(PlaybookConfig::matchesKeywords('nice', ['price']))->toBeFalse()
        ->and(PlaybookConfig::matchesKeywords('anything', []))->toBeTrue();
});

it('chunks long Bangla text with overlap', function (): void {
    $text = implode("\n\n", array_fill(0, 30, 'আমাদের রিটার্ন পলিসি অনুযায়ী পণ্য হাতে পাওয়ার ৩ দিনের মধ্যে ফেরত দেওয়া যায়। ডেলিভারি চার্জ ফেরতযোগ্য নয়।'));
    $chunks = TextChunker::chunk($text, 400, 60);
    expect(count($chunks))->toBeGreaterThan(3);
    foreach ($chunks as $c) {
        expect(mb_strlen($c))->toBeLessThanOrEqual(400);
    }
});

it('knows working hours in Dhaka time', function (): void {
    $hours = ['enabled' => true, 'days' => ['fri' => ['open' => false]]];
    // 2026-12-11 is a Friday.
    expect(WorkingHours::isOpen($hours, CarbonImmutable::parse('2026-12-11 12:00', 'Asia/Dhaka')))->toBeFalse()
        ->and(WorkingHours::isOpen($hours, CarbonImmutable::parse('2026-12-12 12:00', 'Asia/Dhaka')))->toBeTrue()
        ->and(WorkingHours::isOpen($hours, CarbonImmutable::parse('2026-12-12 23:30', 'Asia/Dhaka')))->toBeFalse()
        ->and(WorkingHours::isOpen(['enabled' => false], CarbonImmutable::parse('2026-12-11 03:00', 'Asia/Dhaka')))->toBeTrue();
});
