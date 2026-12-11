<?php

declare(strict_types=1);

namespace App\Enums\Couriers;

use App\Enums\Concerns\EnumHelpers;

enum CourierZone: string
{
    use EnumHelpers;

    case InsideDhaka = 'inside_dhaka';
    case SubArea = 'sub_area';
    case OutsideDhaka = 'outside_dhaka';

    /** Dhaka sub-areas billed as "sub-area" by most couriers. */
    public const array SUB_AREAS = ['savar', 'gazipur', 'narayanganj', 'keraniganj', 'tongi', 'ashulia', 'সাভার', 'গাজীপুর', 'নারায়ণগঞ্জ', 'কেরানীগঞ্জ', 'টঙ্গী', 'আশুলিয়া'];

    public static function forAddress(?string $district, ?string $area = null): self
    {
        $d = mb_strtolower(trim((string) $district));
        $a = mb_strtolower(trim((string) $area));
        foreach (self::SUB_AREAS as $sub) {
            if (($d !== '' && str_contains($d, $sub)) || ($a !== '' && str_contains($a, $sub))) {
                return self::SubArea;
            }
        }
        if ($d === '' || str_contains($d, 'dhaka') || str_contains($d, 'ঢাকা')) {
            return self::InsideDhaka;
        }

        return self::OutsideDhaka;
    }
}
