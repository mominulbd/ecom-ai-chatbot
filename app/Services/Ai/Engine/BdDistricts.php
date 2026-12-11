<?php

declare(strict_types=1);

namespace App\Services\Ai\Engine;

/**
 * The 64 districts of Bangladesh and a free-text resolver (Bangla, English, Banglish, Dhaka areas, typos).
 * Used by the delivery-charge tool and the AI order draft.
 */
final class BdDistricts
{
    /** @var list<array{0: string, 1: string, 2: string}> [code, bn, en] */
    public const ALL = [
        ['dhaka', 'ঢাকা', 'Dhaka'],
        ['faridpur', 'ফরিদপুর', 'Faridpur'],
        ['gazipur', 'গাজীপুর', 'Gazipur'],
        ['gopalganj', 'গোপালগঞ্জ', 'Gopalganj'],
        ['kishoreganj', 'কিশোরগঞ্জ', 'Kishoreganj'],
        ['madaripur', 'মাদারীপুর', 'Madaripur'],
        ['manikganj', 'মানিকগঞ্জ', 'Manikganj'],
        ['munshiganj', 'মুন্সীগঞ্জ', 'Munshiganj'],
        ['narayanganj', 'নারায়ণগঞ্জ', 'Narayanganj'],
        ['narsingdi', 'নরসিংদী', 'Narsingdi'],
        ['rajbari', 'রাজবাড়ী', 'Rajbari'],
        ['shariatpur', 'শরীয়তপুর', 'Shariatpur'],
        ['tangail', 'টাঙ্গাইল', 'Tangail'],
        ['bandarban', 'বান্দরবান', 'Bandarban'],
        ['brahmanbaria', 'ব্রাহ্মণবাড়িয়া', 'Brahmanbaria'],
        ['chandpur', 'চাঁদপুর', 'Chandpur'],
        ['chattogram', 'চট্টগ্রাম', 'Chattogram'],
        ['cumilla', 'কুমিল্লা', 'Cumilla'],
        ['coxs-bazar', 'কক্সবাজার', "Cox's Bazar"],
        ['feni', 'ফেনী', 'Feni'],
        ['khagrachhari', 'খাগড়াছড়ি', 'Khagrachhari'],
        ['lakshmipur', 'লক্ষ্মীপুর', 'Lakshmipur'],
        ['noakhali', 'নোয়াখালী', 'Noakhali'],
        ['rangamati', 'রাঙ্গামাটি', 'Rangamati'],
        ['bogura', 'বগুড়া', 'Bogura'],
        ['joypurhat', 'জয়পুরহাট', 'Joypurhat'],
        ['naogaon', 'নওগাঁ', 'Naogaon'],
        ['natore', 'নাটোর', 'Natore'],
        ['chapainawabganj', 'চাঁপাইনবাবগঞ্জ', 'Chapainawabganj'],
        ['pabna', 'পাবনা', 'Pabna'],
        ['rajshahi', 'রাজশাহী', 'Rajshahi'],
        ['sirajganj', 'সিরাজগঞ্জ', 'Sirajganj'],
        ['bagerhat', 'বাগেরহাট', 'Bagerhat'],
        ['chuadanga', 'চুয়াডাঙ্গা', 'Chuadanga'],
        ['jashore', 'যশোর', 'Jashore'],
        ['jhenaidah', 'ঝিনাইদহ', 'Jhenaidah'],
        ['khulna', 'খুলনা', 'Khulna'],
        ['kushtia', 'কুষ্টিয়া', 'Kushtia'],
        ['magura', 'মাগুরা', 'Magura'],
        ['meherpur', 'মেহেরপুর', 'Meherpur'],
        ['narail', 'নড়াইল', 'Narail'],
        ['satkhira', 'সাতক্ষীরা', 'Satkhira'],
        ['barguna', 'বরগুনা', 'Barguna'],
        ['barishal', 'বরিশাল', 'Barishal'],
        ['bhola', 'ভোলা', 'Bhola'],
        ['jhalokati', 'ঝালকাঠি', 'Jhalokati'],
        ['patuakhali', 'পটুয়াখালী', 'Patuakhali'],
        ['pirojpur', 'পিরোজপুর', 'Pirojpur'],
        ['habiganj', 'হবিগঞ্জ', 'Habiganj'],
        ['moulvibazar', 'মৌলভীবাজার', 'Moulvibazar'],
        ['sunamganj', 'সুনামগঞ্জ', 'Sunamganj'],
        ['sylhet', 'সিলেট', 'Sylhet'],
        ['dinajpur', 'দিনাজপুর', 'Dinajpur'],
        ['gaibandha', 'গাইবান্ধা', 'Gaibandha'],
        ['kurigram', 'কুড়িগ্রাম', 'Kurigram'],
        ['lalmonirhat', 'লালমনিরহাট', 'Lalmonirhat'],
        ['nilphamari', 'নীলফামারী', 'Nilphamari'],
        ['panchagarh', 'পঞ্চগড়', 'Panchagarh'],
        ['rangpur', 'রংপুর', 'Rangpur'],
        ['thakurgaon', 'ঠাকুরগাঁও', 'Thakurgaon'],
        ['jamalpur', 'জামালপুর', 'Jamalpur'],
        ['mymensingh', 'ময়মনসিংহ', 'Mymensingh'],
        ['netrokona', 'নেত্রকোনা', 'Netrokona'],
        ['sherpur', 'শেরপুর', 'Sherpur'],
    ];

    /** Common alternate spellings (old English names, Banglish) -> district code. */
    private const ALIASES = [
        'chittagong' => 'chattogram', 'chottogram' => 'chattogram', 'ctg' => 'chattogram',
        'comilla' => 'cumilla', 'kumilla' => 'cumilla', 'barisal' => 'barishal', 'jessore' => 'jashore',
        'josore' => 'jashore', 'bogra' => 'bogura', 'coxs bazar' => 'coxs-bazar', 'cox bazar' => 'coxs-bazar',
        'coxsbazar' => 'coxs-bazar', 'coxbazar' => 'coxs-bazar', 'chapai nawabganj' => 'chapainawabganj',
        'chapai' => 'chapainawabganj', 'narshingdi' => 'narsingdi', 'norsingdi' => 'narsingdi',
        'narayangonj' => 'narayanganj', 'gazipure' => 'gazipur', 'sylet' => 'sylhet', 'silet' => 'sylhet',
        'mymensing' => 'mymensingh', 'moymonsingh' => 'mymensingh',
    ];

    /** Dhaka-district areas customers often name instead of the district. */
    private const DHAKA_AREAS = [
        'dhaka', 'mirpur', 'uttara', 'dhanmondi', 'gulshan', 'banani', 'mohammadpur', 'badda', 'rampura', 'motijheel', 'jatrabari',
        'khilgaon', 'bashundhara', 'baridhara', 'tejgaon', 'farmgate', 'mohakhali', 'lalbagh', 'old dhaka', 'puran dhaka', 'savar',
        'keraniganj', 'demra', 'shyamoli', 'kallyanpur', 'malibagh', 'moghbazar', 'shantinagar', 'wari', 'khilkhet', 'cantonment',
        'pallabi', 'kafrul', 'adabor', 'hazaribagh', 'kamrangirchar', 'dohar', 'nawabganj dhaka', 'ashulia', 'dhamrai',
        'ঢাকা', 'মিরপুর', 'উত্তরা', 'ধানমন্ডি', 'গুলশান', 'বনানী', 'মোহাম্মদপুর', 'বাড্ডা', 'রামপুরা', 'মতিঝিল', 'যাত্রাবাড়ী',
        'খিলগাঁও', 'বসুন্ধরা', 'বারিধারা', 'তেজগাঁও', 'ফার্মগেট', 'মহাখালী', 'লালবাগ', 'পুরান ঢাকা', 'সাভার', 'কেরানীগঞ্জ', 'ডেমরা',
        'শ্যামলী', 'মালিবাগ', 'মগবাজার', 'শান্তিনগর', 'খিলক্ষেত', 'পল্লবী', 'আশুলিয়া', 'ধামরাই',
    ];

    /**
     * @return array{code: string, bn: string, en: string}|null
     */
    public static function find(string $code): ?array
    {
        foreach (self::ALL as [$c, $bn, $en]) {
            if ($c === $code) {
                return ['code' => $c, 'bn' => $bn, 'en' => $en];
            }
        }

        return null;
    }

    /**
     * Resolves free text to a district.
     *
     * @return array{code: string, bn: string, en: string}|null
     */
    public static function resolve(string $input): ?array
    {
        $t = self::norm($input);
        if ($t === '') {
            return null;
        }

        foreach (self::ALL as [$code, $bn, $en]) {
            $n = self::norm($en);
            if ($t === $code || $t === $n || $t === $bn || $t === str_replace(' ', '', $n)) {
                return self::find($code);
            }
        }

        if (isset(self::ALIASES[$t])) {
            return self::find(self::ALIASES[$t]);
        }

        // Containment: "mirpur 10, dhaka" / "চট্টগ্রাম সদর".
        foreach (self::ALL as [$code, $bn, $en]) {
            $pattern = '/\b'.preg_replace('/[-\s]+/', '[-\s]?', preg_quote(self::norm($en), '/')).'\b/u';
            if (str_contains($t, $bn) || preg_match($pattern, $t) === 1) {
                return self::find($code);
            }
        }

        foreach (self::ALIASES as $alias => $code) {
            if (preg_match('/\b'.preg_quote($alias, '/').'\b/u', $t) === 1) {
                return self::find($code);
            }
        }

        foreach (self::DHAKA_AREAS as $area) {
            if (str_contains($t, $area)) {
                return self::find('dhaka');
            }
        }

        // Typos in English names.
        if (preg_match('/^[a-z -]+$/', $t) === 1 && strlen($t) >= 5) {
            $best = null;
            $bestDist = PHP_INT_MAX;
            foreach (self::ALL as [$code, , $en]) {
                $dist = levenshtein(str_replace(' ', '', $t), str_replace(' ', '', self::norm($en)));
                if ($dist < $bestDist) {
                    $bestDist = $dist;
                    $best = $code;
                }
            }
            if ($best !== null && $bestDist <= 2) {
                return self::find($best);
            }
        }

        return null;
    }

    private static function norm(string $s): string
    {
        $s = mb_strtolower($s);
        $s = str_replace(["'", '’'], '', $s);
        $s = (string) preg_replace('/\b(district|zila|zilla|jela|sadar|city|town)\b/u', ' ', $s);
        $s = (string) preg_replace('/(জেলা|সদর|শহর)/u', ' ', $s);
        $s = (string) preg_replace('/[^\p{L}\p{M}\p{N}\s-]/u', ' ', $s);

        return trim((string) preg_replace('/\s+/u', ' ', $s));
    }
}
