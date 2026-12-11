<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Enums\DeliveryStatus;
use App\Enums\MessageDirection;
use App\Enums\SenderType;
use App\Models\Conversation;
use App\Models\Message;
use Database\Factories\Concerns\TenantFactory;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Message>
 */
class MessageFactory extends Factory
{
    use TenantFactory;

    public function definition(): array
    {
        $text = fake()->sentence();

        return [
            'workspace_id' => $this->workspaceId(),
            'conversation_id' => fn (array $a) => Conversation::factory()->state(['workspace_id' => $a['workspace_id']]),
            'channel_id' => fn (array $a) => Conversation::query()->withoutGlobalScopes()->whereKey($a['conversation_id'])->value('channel_id'),
            'direction' => MessageDirection::Inbound,
            'sender_type' => SenderType::Customer,
            'content' => ['type' => 'text', 'text' => $text],
            'text' => $text,
            'external_id' => 'm_'.fake()->unique()->bothify('????????????????'),
            'delivery_status' => DeliveryStatus::Delivered,
            'sent_at' => now(),
        ];
    }

    public function outbound(SenderType $sender = SenderType::Ai): static
    {
        return $this->state(fn () => [
            'direction' => MessageDirection::Outbound,
            'sender_type' => $sender,
            'delivery_status' => DeliveryStatus::Sent,
        ]);
    }
}
