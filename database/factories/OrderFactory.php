<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Enums\ActorType;
use App\Enums\OrderSource;
use App\Enums\OrderStatus;
use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use App\Models\Order;
use App\Models\Workspace;
use Database\Factories\Concerns\TenantFactory;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * `number` comes from the workspace sequence (1001, 1002, ...).
 *
 * @extends Factory<Order>
 */
class OrderFactory extends Factory
{
    use TenantFactory;

    public function definition(): array
    {
        $subtotal = fake()->numberBetween(5, 50) * 10000;
        $delivery = 6000;

        return [
            'workspace_id' => $this->workspaceId(),
            'number' => fn (array $a) => Workspace::query()->whereKey($a['workspace_id'])->firstOrFail()->nextSequence('order'),
            'status' => OrderStatus::Confirmed,
            'source' => OrderSource::Messenger,
            'payment_method' => PaymentMethod::Cod,
            'payment_status' => PaymentStatus::Unpaid,
            'customer_name' => fake()->name(),
            'customer_phone' => '+8801'.fake()->randomElement(['3', '5', '7', '8', '9']).fake()->numerify('########'),
            'shipping_address' => fake()->streetAddress().', Dhaka',
            'district' => 'Dhaka',
            'subtotal_minor' => $subtotal,
            'delivery_charge_minor' => $delivery,
            'discount_minor' => 0,
            'total_minor' => $subtotal + $delivery,
            'created_by_type' => ActorType::User,
            'confirmed_at' => now(),
        ];
    }

    public function draft(): static
    {
        return $this->state(fn () => ['status' => OrderStatus::Draft, 'confirmed_at' => null, 'created_by_type' => ActorType::Ai]);
    }
}
