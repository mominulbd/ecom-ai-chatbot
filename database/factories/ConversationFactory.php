<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Enums\AiMode;
use App\Enums\ChannelType;
use App\Enums\ConversationStatus;
use App\Models\Channel;
use App\Models\Contact;
use App\Models\ContactIdentity;
use App\Models\Conversation;
use Database\Factories\Concerns\TenantFactory;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * Creates the contact, channel and contact identity in the same workspace unless given.
 *
 * @extends Factory<Conversation>
 */
class ConversationFactory extends Factory
{
    use TenantFactory;

    public function definition(): array
    {
        return [
            'workspace_id' => $this->workspaceId(),
            'channel_id' => fn (array $a) => Channel::factory()->state(['workspace_id' => $a['workspace_id']]),
            'contact_id' => fn (array $a) => Contact::factory()->state(['workspace_id' => $a['workspace_id']]),
            'channel_type' => fn (array $a) => $this->channelType($a['channel_id']),
            'contact_identity_id' => fn (array $a) => ContactIdentity::query()->create([
                'workspace_id' => $a['workspace_id'],
                'contact_id' => $a['contact_id'],
                'channel_id' => $a['channel_id'],
                'channel_type' => $a['channel_type'],
                'external_user_id' => (string) fake()->unique()->numerify('################'),
            ])->id,
            'status' => ConversationStatus::Open,
            'ai_mode' => AiMode::Ai,
            'last_message_at' => now(),
            'last_customer_message_at' => now(),
            'last_message_preview' => fake()->sentence(),
            'unread_count' => 0,
        ];
    }

    public function human(): static
    {
        return $this->state(fn () => ['ai_mode' => AiMode::Human, 'ai_paused_reason' => 'takeover']);
    }

    public function closed(): static
    {
        return $this->state(fn () => ['status' => ConversationStatus::Closed, 'closed_at' => now()]);
    }

    private function channelType(mixed $channelId): ChannelType
    {
        $type = Channel::query()->withoutGlobalScopes()->whereKey($channelId)->value('type');

        return $type instanceof ChannelType ? $type : ChannelType::from((string) ($type ?? ChannelType::Messenger->value));
    }
}
