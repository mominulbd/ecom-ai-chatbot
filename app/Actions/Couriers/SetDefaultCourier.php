<?php

declare(strict_types=1);

namespace App\Actions\Couriers;

use App\Models\CourierAccount;

final class SetDefaultCourier
{
    public function handle(CourierAccount $account): CourierAccount
    {
        CourierAccount::query()->where('id', '!=', $account->id)->where('is_default', true)->update(['is_default' => false]);
        $account->forceFill(['is_default' => true])->save();

        return $account;
    }
}
