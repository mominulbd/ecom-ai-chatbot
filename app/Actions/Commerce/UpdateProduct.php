<?php

declare(strict_types=1);

namespace App\Actions\Commerce;

use App\Models\Product;
use App\Models\User;

final class UpdateProduct
{
    public function __construct(private SaveProduct $save) {}

    /**
     * @param  array<string, mixed>  $data
     */
    public function handle(Product $product, ?User $actor, array $data): Product
    {
        return $this->save->handle($product, $actor, $data);
    }
}
