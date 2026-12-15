<?php

declare(strict_types=1);

namespace App\Notifications\Admin;

use App\Actions\Workspace\Settings\NotificationPreferences;
use App\Enums\ChannelStatus;
use App\Models\Channel;
use App\Models\Membership;
use App\Models\User;
use App\Notifications\WorkspaceNotification;
use Illuminate\Notifications\Messages\MailMessage;

/**
 * Sent by platform support from the admin console ("Notify tenant"): one of the workspace's channels needs
 * attention and the owner/admins should reconnect it. In-app (kind `channel_reauth`, always on) + email in the
 * reader's locale, deep link to Channels.
 */
final class ChannelAttentionNotification extends WorkspaceNotification
{
    /** Brand names (identical in Bangla and English copy). */
    public const array TYPE_NAMES = [
        'messenger' => 'Facebook Messenger',
        'fb_comments' => 'Facebook',
        'instagram' => 'Instagram',
        'whatsapp' => 'WhatsApp',
        'tiktok' => 'TikTok',
    ];

    public function __construct(public readonly Channel $channel) {}

    public function kind(): string
    {
        return 'channel_reauth';
    }

    public function workspaceId(): string
    {
        return (string) $this->channel->workspace_id;
    }

    /** `reconnect` when the token is gone, otherwise a softer "needs attention". */
    public function variant(): string
    {
        return $this->channel->status === ChannelStatus::NeedsReauth ? 'reconnect' : 'attention';
    }

    public function titleKey(): string
    {
        return 'admin_channels.notification.'.$this->variant().'.title';
    }

    public function bodyKey(): string
    {
        return 'admin_channels.notification.'.$this->variant().'.body';
    }

    public function params(): array
    {
        return [
            'channel' => (string) $this->channel->name,
            'type' => self::TYPE_NAMES[$this->channel->type->value],
        ];
    }

    public function url(): string
    {
        return '/channels';
    }

    public function meta(): array
    {
        return ['channel_id' => $this->channel->getKey(), 'channel_type' => $this->channel->type->value, 'source' => 'platform_support'];
    }

    public function via(object $notifiable): array
    {
        $channels = parent::via($notifiable);
        if ($notifiable instanceof User && class_exists(NotificationPreferences::class)) {
            $membership = Membership::query()->where('workspace_id', $this->workspaceId())->where('user_id', $notifiable->getKey())->first();
            if ($membership !== null && ! NotificationPreferences::allows($membership, $this->kind(), 'email')) {
                return $channels;
            }
        }

        return [...$channels, 'mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $params = self::renderParams($this->params());

        return (new MailMessage)
            ->subject(__($this->titleKey(), $params))
            ->greeting(__('admin_channels.mail.greeting', ['name' => $notifiable->name ?? '']))
            ->line(__($this->bodyKey(), $params))
            ->line(__('admin_channels.mail.why'))
            ->action(__('admin_channels.mail.action'), url($this->url()))
            ->salutation(__('admin_channels.mail.salutation'));
    }
}
