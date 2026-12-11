<?php

declare(strict_types=1);

namespace App\Services\Commerce;

use App\Support\BanglaDigits;

/**
 * Bangladesh districts (64) and the thanas/areas the delivery-zone matcher knows.
 * Keys are lowercase Latin (stored on orders.district / orders.area and delivery_zones.areas).
 */
final class BdGeo
{
    /** @var array<string, array{bn: string, en: string, division: string}> */
    public const array DISTRICTS = [
        'dhaka' => ['bn' => 'ঢাকা', 'en' => 'Dhaka', 'division' => 'dhaka'],
        'gazipur' => ['bn' => 'গাজীপুর', 'en' => 'Gazipur', 'division' => 'dhaka'],
        'narayanganj' => ['bn' => 'নারায়ণগঞ্জ', 'en' => 'Narayanganj', 'division' => 'dhaka'],
        'narsingdi' => ['bn' => 'নরসিংদী', 'en' => 'Narsingdi', 'division' => 'dhaka'],
        'manikganj' => ['bn' => 'মানিকগঞ্জ', 'en' => 'Manikganj', 'division' => 'dhaka'],
        'munshiganj' => ['bn' => 'মুন্সিগঞ্জ', 'en' => 'Munshiganj', 'division' => 'dhaka'],
        'tangail' => ['bn' => 'টাঙ্গাইল', 'en' => 'Tangail', 'division' => 'dhaka'],
        'kishoreganj' => ['bn' => 'কিশোরগঞ্জ', 'en' => 'Kishoreganj', 'division' => 'dhaka'],
        'faridpur' => ['bn' => 'ফরিদপুর', 'en' => 'Faridpur', 'division' => 'dhaka'],
        'gopalganj' => ['bn' => 'গোপালগঞ্জ', 'en' => 'Gopalganj', 'division' => 'dhaka'],
        'madaripur' => ['bn' => 'মাদারীপুর', 'en' => 'Madaripur', 'division' => 'dhaka'],
        'rajbari' => ['bn' => 'রাজবাড়ী', 'en' => 'Rajbari', 'division' => 'dhaka'],
        'shariatpur' => ['bn' => 'শরীয়তপুর', 'en' => 'Shariatpur', 'division' => 'dhaka'],
        'chattogram' => ['bn' => 'চট্টগ্রাম', 'en' => 'Chattogram', 'division' => 'chattogram'],
        'coxs_bazar' => ['bn' => 'কক্সবাজার', 'en' => "Cox's Bazar", 'division' => 'chattogram'],
        'cumilla' => ['bn' => 'কুমিল্লা', 'en' => 'Cumilla', 'division' => 'chattogram'],
        'brahmanbaria' => ['bn' => 'ব্রাহ্মণবাড়িয়া', 'en' => 'Brahmanbaria', 'division' => 'chattogram'],
        'chandpur' => ['bn' => 'চাঁদপুর', 'en' => 'Chandpur', 'division' => 'chattogram'],
        'feni' => ['bn' => 'ফেনী', 'en' => 'Feni', 'division' => 'chattogram'],
        'lakshmipur' => ['bn' => 'লক্ষ্মীপুর', 'en' => 'Lakshmipur', 'division' => 'chattogram'],
        'noakhali' => ['bn' => 'নোয়াখালী', 'en' => 'Noakhali', 'division' => 'chattogram'],
        'rangamati' => ['bn' => 'রাঙ্গামাটি', 'en' => 'Rangamati', 'division' => 'chattogram'],
        'khagrachhari' => ['bn' => 'খাগড়াছড়ি', 'en' => 'Khagrachhari', 'division' => 'chattogram'],
        'bandarban' => ['bn' => 'বান্দরবান', 'en' => 'Bandarban', 'division' => 'chattogram'],
        'rajshahi' => ['bn' => 'রাজশাহী', 'en' => 'Rajshahi', 'division' => 'rajshahi'],
        'bogura' => ['bn' => 'বগুড়া', 'en' => 'Bogura', 'division' => 'rajshahi'],
        'pabna' => ['bn' => 'পাবনা', 'en' => 'Pabna', 'division' => 'rajshahi'],
        'sirajganj' => ['bn' => 'সিরাজগঞ্জ', 'en' => 'Sirajganj', 'division' => 'rajshahi'],
        'naogaon' => ['bn' => 'নওগাঁ', 'en' => 'Naogaon', 'division' => 'rajshahi'],
        'natore' => ['bn' => 'নাটোর', 'en' => 'Natore', 'division' => 'rajshahi'],
        'chapainawabganj' => ['bn' => 'চাঁপাইনবাবগঞ্জ', 'en' => 'Chapainawabganj', 'division' => 'rajshahi'],
        'joypurhat' => ['bn' => 'জয়পুরহাট', 'en' => 'Joypurhat', 'division' => 'rajshahi'],
        'khulna' => ['bn' => 'খুলনা', 'en' => 'Khulna', 'division' => 'khulna'],
        'jashore' => ['bn' => 'যশোর', 'en' => 'Jashore', 'division' => 'khulna'],
        'satkhira' => ['bn' => 'সাতক্ষীরা', 'en' => 'Satkhira', 'division' => 'khulna'],
        'bagerhat' => ['bn' => 'বাগেরহাট', 'en' => 'Bagerhat', 'division' => 'khulna'],
        'kushtia' => ['bn' => 'কুষ্টিয়া', 'en' => 'Kushtia', 'division' => 'khulna'],
        'jhenaidah' => ['bn' => 'ঝিনাইদহ', 'en' => 'Jhenaidah', 'division' => 'khulna'],
        'magura' => ['bn' => 'মাগুরা', 'en' => 'Magura', 'division' => 'khulna'],
        'narail' => ['bn' => 'নড়াইল', 'en' => 'Narail', 'division' => 'khulna'],
        'chuadanga' => ['bn' => 'চুয়াডাঙ্গা', 'en' => 'Chuadanga', 'division' => 'khulna'],
        'meherpur' => ['bn' => 'মেহেরপুর', 'en' => 'Meherpur', 'division' => 'khulna'],
        'barishal' => ['bn' => 'বরিশাল', 'en' => 'Barishal', 'division' => 'barishal'],
        'bhola' => ['bn' => 'ভোলা', 'en' => 'Bhola', 'division' => 'barishal'],
        'patuakhali' => ['bn' => 'পটুয়াখালী', 'en' => 'Patuakhali', 'division' => 'barishal'],
        'pirojpur' => ['bn' => 'পিরোজপুর', 'en' => 'Pirojpur', 'division' => 'barishal'],
        'barguna' => ['bn' => 'বরগুনা', 'en' => 'Barguna', 'division' => 'barishal'],
        'jhalokati' => ['bn' => 'ঝালকাঠি', 'en' => 'Jhalokati', 'division' => 'barishal'],
        'sylhet' => ['bn' => 'সিলেট', 'en' => 'Sylhet', 'division' => 'sylhet'],
        'moulvibazar' => ['bn' => 'মৌলভীবাজার', 'en' => 'Moulvibazar', 'division' => 'sylhet'],
        'habiganj' => ['bn' => 'হবিগঞ্জ', 'en' => 'Habiganj', 'division' => 'sylhet'],
        'sunamganj' => ['bn' => 'সুনামগঞ্জ', 'en' => 'Sunamganj', 'division' => 'sylhet'],
        'rangpur' => ['bn' => 'রংপুর', 'en' => 'Rangpur', 'division' => 'rangpur'],
        'dinajpur' => ['bn' => 'দিনাজপুর', 'en' => 'Dinajpur', 'division' => 'rangpur'],
        'gaibandha' => ['bn' => 'গাইবান্ধা', 'en' => 'Gaibandha', 'division' => 'rangpur'],
        'kurigram' => ['bn' => 'কুড়িগ্রাম', 'en' => 'Kurigram', 'division' => 'rangpur'],
        'lalmonirhat' => ['bn' => 'লালমনিরহাট', 'en' => 'Lalmonirhat', 'division' => 'rangpur'],
        'nilphamari' => ['bn' => 'নীলফামারী', 'en' => 'Nilphamari', 'division' => 'rangpur'],
        'panchagarh' => ['bn' => 'পঞ্চগড়', 'en' => 'Panchagarh', 'division' => 'rangpur'],
        'thakurgaon' => ['bn' => 'ঠাকুরগাঁও', 'en' => 'Thakurgaon', 'division' => 'rangpur'],
        'mymensingh' => ['bn' => 'ময়মনসিংহ', 'en' => 'Mymensingh', 'division' => 'mymensingh'],
        'jamalpur' => ['bn' => 'জামালপুর', 'en' => 'Jamalpur', 'division' => 'mymensingh'],
        'netrokona' => ['bn' => 'নেত্রকোনা', 'en' => 'Netrokona', 'division' => 'mymensingh'],
        'sherpur' => ['bn' => 'শেরপুর', 'en' => 'Sherpur', 'division' => 'mymensingh'],
    ];

    /** Common aliases → district key (old spellings, Banglish). */
    private const array DISTRICT_ALIASES = [
        'chittagong' => 'chattogram', 'ctg' => 'chattogram', 'comilla' => 'cumilla', 'jessore' => 'jashore',
        'barisal' => 'barishal', 'bogra' => 'bogura', 'coxsbazar' => 'coxs_bazar', "cox's bazar" => 'coxs_bazar',
        'cox bazar' => 'coxs_bazar', 'nawabganj' => 'chapainawabganj', 'চিটাগাং' => 'chattogram',
    ];

    /** Thanas / areas: key => [bn, en, district]. Dhaka metro first. */
    public const array AREAS = [
        'dhanmondi' => ['ধানমন্ডি', 'Dhanmondi', 'dhaka'],
        'mirpur' => ['মিরপুর', 'Mirpur', 'dhaka'],
        'mohammadpur' => ['মোহাম্মদপুর', 'Mohammadpur', 'dhaka'],
        'gulshan' => ['গুলশান', 'Gulshan', 'dhaka'],
        'banani' => ['বনানী', 'Banani', 'dhaka'],
        'uttara' => ['উত্তরা', 'Uttara', 'dhaka'],
        'badda' => ['বাড্ডা', 'Badda', 'dhaka'],
        'rampura' => ['রামপুরা', 'Rampura', 'dhaka'],
        'khilgaon' => ['খিলগাঁও', 'Khilgaon', 'dhaka'],
        'motijheel' => ['মতিঝিল', 'Motijheel', 'dhaka'],
        'paltan' => ['পল্টন', 'Paltan', 'dhaka'],
        'ramna' => ['রমনা', 'Ramna', 'dhaka'],
        'tejgaon' => ['তেজগাঁও', 'Tejgaon', 'dhaka'],
        'farmgate' => ['ফার্মগেট', 'Farmgate', 'dhaka'],
        'kawran_bazar' => ['কারওয়ান বাজার', 'Kawran Bazar', 'dhaka'],
        'lalbagh' => ['লালবাগ', 'Lalbagh', 'dhaka'],
        'kotwali' => ['কোতোয়ালী', 'Kotwali', 'dhaka'],
        'jatrabari' => ['যাত্রাবাড়ী', 'Jatrabari', 'dhaka'],
        'demra' => ['ডেমরা', 'Demra', 'dhaka'],
        'shyampur' => ['শ্যামপুর', 'Shyampur', 'dhaka'],
        'kamrangirchar' => ['কামরাঙ্গীরচর', 'Kamrangirchar', 'dhaka'],
        'hazaribagh' => ['হাজারীবাগ', 'Hazaribagh', 'dhaka'],
        'kafrul' => ['কাফরুল', 'Kafrul', 'dhaka'],
        'cantonment' => ['ক্যান্টনমেন্ট', 'Cantonment', 'dhaka'],
        'pallabi' => ['পল্লবী', 'Pallabi', 'dhaka'],
        'shah_ali' => ['শাহ আলী', 'Shah Ali', 'dhaka'],
        'khilkhet' => ['খিলক্ষেত', 'Khilkhet', 'dhaka'],
        'bashundhara' => ['বসুন্ধরা', 'Bashundhara', 'dhaka'],
        'shahbagh' => ['শাহবাগ', 'Shahbagh', 'dhaka'],
        'wari' => ['ওয়ারী', 'Wari', 'dhaka'],
        'sabujbagh' => ['সবুজবাগ', 'Sabujbagh', 'dhaka'],
        'mugda' => ['মুগদা', 'Mugda', 'dhaka'],
        'shantinagar' => ['শান্তিনগর', 'Shantinagar', 'dhaka'],
        'malibagh' => ['মালিবাগ', 'Malibagh', 'dhaka'],
        'mohakhali' => ['মহাখালী', 'Mohakhali', 'dhaka'],
        'savar' => ['সাভার', 'Savar', 'dhaka'],
        'keraniganj' => ['কেরানীগঞ্জ', 'Keraniganj', 'dhaka'],
        'ashulia' => ['আশুলিয়া', 'Ashulia', 'dhaka'],
        'dhamrai' => ['ধামরাই', 'Dhamrai', 'dhaka'],
        'hemayetpur' => ['হেমায়েতপুর', 'Hemayetpur', 'dhaka'],
        'tongi' => ['টঙ্গী', 'Tongi', 'gazipur'],
        'gazipur_sadar' => ['গাজীপুর সদর', 'Gazipur Sadar', 'gazipur'],
        'narayanganj_sadar' => ['নারায়ণগঞ্জ সদর', 'Narayanganj Sadar', 'narayanganj'],
        'fatullah' => ['ফতুল্লা', 'Fatullah', 'narayanganj'],
        'siddhirganj' => ['সিদ্ধিরগঞ্জ', 'Siddhirganj', 'narayanganj'],
        'panchlaish' => ['পাঁচলাইশ', 'Panchlaish', 'chattogram'],
        'kotwali_ctg' => ['কোতোয়ালী (চট্টগ্রাম)', 'Kotwali (Chattogram)', 'chattogram'],
        'agrabad' => ['আগ্রাবাদ', 'Agrabad', 'chattogram'],
        'halishahar' => ['হালিশহর', 'Halishahar', 'chattogram'],
        'chandgaon' => ['চান্দগাঁও', 'Chandgaon', 'chattogram'],
        'pahartali' => ['পাহাড়তলী', 'Pahartali', 'chattogram'],
        'rangpur_sadar' => ['রংপুর সদর', 'Rangpur Sadar', 'rangpur'],
        'sylhet_sadar' => ['সিলেট সদর', 'Sylhet Sadar', 'sylhet'],
        'rajshahi_sadar' => ['রাজশাহী সদর', 'Rajshahi Sadar', 'rajshahi'],
        'khulna_sadar' => ['খুলনা সদর', 'Khulna Sadar', 'khulna'],
    ];

    /** Localities inside a thana: area key => thana key. */
    public const array AREA_PARENT = ['hemayetpur' => 'savar', 'ashulia' => 'savar', 'bashundhara' => 'badda', 'farmgate' => 'tejgaon', 'kawran_bazar' => 'tejgaon', 'agrabad' => 'kotwali_ctg'];

    public static function districtLabel(?string $key, ?string $locale = null): ?string
    {
        if ($key === null) {
            return null;
        }
        $d = self::DISTRICTS[self::districtKey($key) ?? ''] ?? null;

        return $d ? $d[($locale ?? app()->getLocale()) === 'en' ? 'en' : 'bn'] : $key;
    }

    public static function areaLabel(?string $key, ?string $locale = null): ?string
    {
        if ($key === null) {
            return null;
        }
        $a = self::AREAS[$key] ?? null;

        return $a ? $a[($locale ?? app()->getLocale()) === 'en' ? 1 : 0] : $key;
    }

    /** Normalise a district name or key (Latin/Bangla, old spellings) to its key. */
    public static function districtKey(?string $input): ?string
    {
        $v = mb_strtolower(trim((string) $input));
        if ($v === '') {
            return null;
        }
        $slug = str_replace([' ', '-'], '_', $v);
        if (isset(self::DISTRICTS[$slug])) {
            return $slug;
        }
        if (isset(self::DISTRICT_ALIASES[$v])) {
            return self::DISTRICT_ALIASES[$v];
        }
        foreach (self::DISTRICTS as $key => $d) {
            if ($d['bn'] === $v || mb_strtolower($d['en']) === $v) {
                return $key;
            }
        }

        return null;
    }

    /**
     * Find district + area mentioned in free text (address tester, AI). The most specific (area) wins.
     *
     * @return array{district: ?string, area: ?string, thana: ?string}
     */
    public static function detect(string $text): array
    {
        $hay = ' '.mb_strtolower(BanglaDigits::toLatin($text)).' ';
        $area = null;
        $bestLen = 0;
        foreach (self::AREAS as $key => [$bn, $en]) {
            foreach ([$bn, mb_strtolower($en)] as $needle) {
                if (mb_strlen($needle) > $bestLen && mb_strpos($hay, $needle) !== false) {
                    $area = $key;
                    $bestLen = mb_strlen($needle);
                }
            }
        }
        $district = $area ? self::AREAS[$area][2] : null;
        if ($district === null) {
            foreach (self::DISTRICTS as $key => $d) {
                if (mb_strpos($hay, $d['bn']) !== false || mb_strpos($hay, mb_strtolower($d['en'])) !== false) {
                    $district = $key;
                    break;
                }
            }
            foreach (self::DISTRICT_ALIASES as $alias => $key) {
                if ($district === null && mb_strpos($hay, $alias) !== false) {
                    $district = $key;
                }
            }
        }

        return ['district' => $district, 'area' => $area, 'thana' => $area ? (self::AREA_PARENT[$area] ?? $area) : null];
    }

    /**
     * Options for selects: [{value, label_bn, label_en, district?}].
     *
     * @return array{districts: list<array{value: string, bn: string, en: string}>, areas: list<array{value: string, bn: string, en: string, district: string}>}
     */
    public static function options(): array
    {
        $districts = [];
        foreach (self::DISTRICTS as $key => $d) {
            $districts[] = ['value' => $key, 'bn' => $d['bn'], 'en' => $d['en']];
        }
        $areas = [];
        foreach (self::AREAS as $key => [$bn, $en, $district]) {
            $areas[] = ['value' => $key, 'bn' => $bn, 'en' => $en, 'district' => $district];
        }

        return ['districts' => $districts, 'areas' => $areas];
    }
}
