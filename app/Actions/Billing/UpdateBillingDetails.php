<?php

declare(strict_types=1);

namespace App\Actions\Billing;

use App\Models\Workspace;
use App\Services\Billing\Entitlements;
use App\Support\Audit;

/** Buyer tax details printed on invoices (registered name, BIN, address, billing email). */
final class UpdateBillingDetails
{
    public function __construct(private readonly Entitlements $entitlements) {}

    /**
     * @param  array{name?: string|null, bin?: string|null, address?: string|null, email?: string|null}  $data
     * @return array<string, string|null>
     */
    public function handle(Workspace $workspace, array $data): array
    {
        $sub = $this->entitlements->subscription($workspace);
        $sub->billing_details = array_merge($sub->billing_details ?? [], array_intersect_key($data, array_flip(['name', 'bin', 'address', 'email'])));
        $sub->save();

        Audit::record('billing.details_updated', $sub, ['fields' => array_keys($data)]);

        return $sub->billing_details;
    }
}
