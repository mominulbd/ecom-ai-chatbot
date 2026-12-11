<?php

declare(strict_types=1);

namespace App\Actions\Commerce;

use App\Models\Product;
use App\Models\User;
use App\Models\Workspace;
use App\Services\Billing\Entitlements;

final class CreateProduct
{
    public function __construct(private SaveProduct $save) {}

    /**
     * @param  array<string, mixed>  $data
     */
    public function handle(Workspace $workspace, ?User $actor, array $data): Product
    {
        // Billing (additive): plan product limit (no-op until plans are seeded).
        app(Entitlements::class)->ensure($workspace, 'products');

        return $this->save->handle(null, $actor, $data);
    }
}
