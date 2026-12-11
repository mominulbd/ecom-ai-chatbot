<?php

declare(strict_types=1);

namespace App\Services\Ai\Engine;

/**
 * Canned customer-facing texts in the customer's register (bn / banglish / en) and honorific (apni / tumi).
 * These go to customers, so they follow the conversation language, not the UI locale.
 */
final class Templates
{
    private const T = [
        'handoff' => [
            'bn' => [
                'apni' => 'ধন্যবাদ! আপনার বিষয়টি আমাদের একজন প্রতিনিধিকে জানিয়েছি, উনি শীঘ্রই আপনাকে উত্তর দেবেন। 🙏',
                'tumi' => 'ধন্যবাদ! তোমার বিষয়টি আমাদের একজন প্রতিনিধিকে জানিয়েছি, উনি শীঘ্রই তোমাকে উত্তর দেবেন। 🙏',
            ],
            'banglish' => [
                'apni' => 'Dhonnobad! Apnar bishoyti amader ekjon representative ke janiyechi, uni shighroi apnake reply diben. 🙏',
                'tumi' => 'Dhonnobad! Tomar bishoyti amader ekjon representative ke janiyechi, uni shighroi tomake reply diben. 🙏',
            ],
            'en' => [
                'apni' => "Thank you! I've passed this to our team, and a team member will reply to you shortly. 🙏",
                'tumi' => "Thanks! I've passed this to our team, and a team member will reply to you shortly. 🙏",
            ],
        ],
        'price_check' => [
            'bn' => [
                'apni' => 'একটু অপেক্ষা করুন, দামটা কনফার্ম করে জানাচ্ছি। আমাদের একজন প্রতিনিধি শীঘ্রই উত্তর দেবেন।',
                'tumi' => 'একটু অপেক্ষা করো, দামটা কনফার্ম করে জানাচ্ছি। আমাদের একজন প্রতিনিধি শীঘ্রই উত্তর দেবেন।',
            ],
            'banglish' => [
                'apni' => 'Ektu opekkha korun, damta confirm kore janacchi. Amader ekjon representative shighroi reply diben.',
                'tumi' => 'Ektu opekkha koro, damta confirm kore janacchi. Amader ekjon representative shighroi reply diben.',
            ],
            'en' => [
                'apni' => 'Let me confirm the details for you. A team member will reply shortly.',
                'tumi' => 'Let me confirm the details for you. A team member will reply shortly.',
            ],
        ],
        'unavailable' => [
            'bn' => [
                'apni' => 'দুঃখিত, এই মুহূর্তে উত্তর দিতে একটু সমস্যা হচ্ছে। আমাদের একজন প্রতিনিধি শীঘ্রই আপনাকে উত্তর দেবেন।',
                'tumi' => 'দুঃখিত, এই মুহূর্তে উত্তর দিতে একটু সমস্যা হচ্ছে। আমাদের একজন প্রতিনিধি শীঘ্রই তোমাকে উত্তর দেবেন।',
            ],
            'banglish' => [
                'apni' => 'Dukkhito, ei muhurte reply dite ektu somossa hocche. Amader ekjon representative shighroi apnake reply diben.',
                'tumi' => 'Dukkhito, ei muhurte reply dite ektu somossa hocche. Amader ekjon representative shighroi tomake reply diben.',
            ],
            'en' => [
                'apni' => "Sorry, I'm having trouble answering right now. A team member will reply to you shortly.",
                'tumi' => "Sorry, I'm having trouble answering right now. A team member will reply to you shortly.",
            ],
        ],
        'order_confirm' => [
            'bn' => ['apni' => 'অর্ডার কনফার্ম করতে নিচের বাটনে চাপ দিন।', 'tumi' => 'অর্ডার কনফার্ম করতে নিচের বাটনে চাপ দাও।'],
            'banglish' => ['apni' => 'Order confirm korte nicher button e chap din.', 'tumi' => 'Order confirm korte nicher button e chap dao.'],
            'en' => ['apni' => 'Tap the button below to confirm your order.', 'tumi' => 'Tap the button below to confirm your order.'],
        ],
    ];

    public static function get(string $key, string $register, string $honorific = 'apni'): string
    {
        $register = in_array($register, ['bn', 'banglish', 'en'], true) ? $register : 'bn';
        $honorific = $honorific === 'tumi' ? 'tumi' : 'apni';

        return self::T[$key][$register][$honorific];
    }

    /**
     * Order confirm / cancel quick replies (the CHANNELS formatter renders them as buttons; the postback payload is
     * handled by the inbound flow, never by the LLM).
     *
     * @return list<array{title: string, payload: string}>
     */
    public static function orderButtons(string $orderId, string $register): array
    {
        return $register === 'bn'
            ? [['title' => '✅ কনফার্ম', 'payload' => 'ORDER_CONFIRM:'.$orderId], ['title' => '❌ বাতিল', 'payload' => 'ORDER_CANCEL:'.$orderId]]
            : [['title' => '✅ Confirm', 'payload' => 'ORDER_CONFIRM:'.$orderId], ['title' => '❌ Cancel', 'payload' => 'ORDER_CANCEL:'.$orderId]];
    }

    /** {{name}} / {{business}} placeholders. */
    public static function render(string $template, ?string $name = null, ?string $business = null): string
    {
        $out = (string) preg_replace('/\{\{\s*name\s*\}\}/u', trim((string) $name), $template);
        $out = (string) preg_replace('/\{\{\s*business\s*\}\}/u', trim((string) $business), $out);

        return trim((string) preg_replace('/[ \t]{2,}/u', ' ', $out));
    }
}
