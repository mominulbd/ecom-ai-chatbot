<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Enums\ChannelStatus;
use App\Enums\ChannelType;
use App\Models\Channel;
use Database\Factories\Concerns\TenantFactory;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Channel>
 */
class ChannelFactory extends Factory
{
    use TenantFactory;

    public function definition(): array
    {
        return [
            'workspace_id' => $this->workspaceId(),
            'type' => ChannelType::Messenger,
            'status' => ChannelStatus::Active,
            'name' => fake()->company().' Page',
            'external_id' => (string) fake()->unique()->numerify('1##############'),
            'access_token' => 'test-token-'.fake()->uuid(),
            'scopes' => ['pages_messaging'],
            'ai_enabled' => true,
            'webhook_subscribed' => true,
            'connected_at' => now(),
        ];
    }

    public function type(ChannelType $type): static
    {
        return $this->state(fn () => ['type' => $type]);
    }

    public function whatsapp(): static
    {
        return $this->state(fn () => [
            'type' => ChannelType::Whatsapp,
            'name' => '+880 1711-000000',
            'external_parent_id' => (string) fake()->numerify('2#############'),
        ]);
    }

    public function instagram(): static
    {
        return $this->state(fn () => ['type' => ChannelType::Instagram, 'username' => fake()->userName()]);
    }
}
