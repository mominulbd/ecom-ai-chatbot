<?php

declare(strict_types=1);

namespace App\Actions\Couriers;

use App\Models\CourierAccount;
use App\Models\CourierRoutingRule;
use App\Support\Audit;
use Illuminate\Support\Facades\DB;

/**
 * Removes the connection (credentials are deleted with the row). Existing consignments keep their
 * courier code; routing rules that pointed at it are switched off.
 */
final class DisconnectCourier
{
    public function handle(CourierAccount $account): void
    {
        DB::transaction(function () use ($account) {
            CourierRoutingRule::query()->where('courier', $account->courier->value)->update(['is_active' => false]);
            Audit::record('courier.disconnected', $account, ['courier' => $account->courier->value]);
            $account->delete();
        });
    }
}
