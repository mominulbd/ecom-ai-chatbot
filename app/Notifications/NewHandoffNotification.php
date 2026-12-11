<?php

declare(strict_types=1);

namespace App\Notifications;

use App\Models\Conversation;

/**
 * A conversation was handed off from the AI to a human. Send from the handoff flow (INBOX/AI):
 *
 *     (new NewHandoffNotification($conversation))->notifyMembers($conversation->workspace ?? CurrentWorkspace::get());
 */
final class NewHandoffNotification extends WorkspaceNotification
{
    public function __construct(public readonly Conversation $conversation) {}

    public function kind(): string
    {
        return 'handoff';
    }

    public function workspaceId(): string
    {
        return (string) $this->conversation->workspace_id;
    }

    public function titleKey(): string
    {
        return 'workspace.notifications.messages.handoff.title';
    }

    public function bodyKey(): string
    {
        return 'workspace.notifications.messages.handoff.body';
    }

    public function params(): array
    {
        $this->conversation->loadMissing('contact');

        return [
            'name' => (string) ($this->conversation->contact->display_name ?? '—'),
            'reason' => (string) ($this->conversation->handoff_reason ?? ''),
        ];
    }

    public function url(): string
    {
        return '/inbox/'.$this->conversation->getKey();
    }

    public function meta(): array
    {
        return ['conversation_id' => $this->conversation->getKey(), 'channel_type' => $this->conversation->channel_type->value];
    }
}
