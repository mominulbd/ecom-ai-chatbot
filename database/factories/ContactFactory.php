<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Models\Contact;
use Database\Factories\Concerns\TenantFactory;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Contact>
 */
class ContactFactory extends Factory
{
    use TenantFactory;

    public function definition(): array
    {
        return [
            'workspace_id' => $this->workspaceId(),
            'display_name' => fake()->name(),
            'phone' => '+8801'.fake()->randomElement(['3', '5', '6', '7', '8', '9']).fake()->numerify('########'),
            'district' => fake()->randomElement(['Dhaka', 'Chattogram', 'Sylhet', 'Khulna', 'Rajshahi']),
            'address' => fake()->streetAddress(),
            'profile' => [],
            'last_seen_at' => now(),
        ];
    }
}
