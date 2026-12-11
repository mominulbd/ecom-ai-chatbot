<?php

declare(strict_types=1);

namespace App\Actions\Commerce;

use App\Models\DeliveryZone;
use Illuminate\Support\Facades\DB;

final class ReorderDeliveryZones
{
    /**
     * @param  list<string>  $ids  zone ids in the new order
     */
    public function handle(array $ids): void
    {
        DB::transaction(function () use ($ids): void {
            $position = 0;
            foreach ($ids as $id) {
                DeliveryZone::query()->whereKey($id)->update(['position' => $position++]);
            }
        });
    }
}
