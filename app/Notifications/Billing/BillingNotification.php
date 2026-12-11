<?php

declare(strict_types=1);

namespace App\Notifications\Billing;

use App\Actions\Workspace\Settings\NotificationPreferences;
use App\Models\Membership;
use App\Models\User;
use App\Models\Workspace;
use App\Notifications\WorkspaceNotification;
use Illuminate\Notifications\Messages\MailMessage;

/**
 * Billing notifications: in-app (database + broadcast, kind 'billing') and email.
 */
abstract class BillingNotification extends WorkspaceNotification
{
    public function __construct(public readonly Workspace $workspace) {}

    /** Preference event key (Settings › Notifications › billing group): billing_reminder by default. */
    public function kind(): string
    {
        return 'billing_reminder';
    }

    public function workspaceId(): string
    {
        return (string) $this->workspace->getKey();
    }

    public function url(): string
    {
        return '/billing';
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
        $locale = $notifiable->locale ?? app()->getLocale();
        $params = self::renderParams($this->params());

        return (new MailMessage)
            ->subject(__($this->titleKey(), $params, $locale))
            ->greeting(__('billing.mail.greeting', ['name' => $notifiable->name ?? ''], $locale))
            ->line(__($this->bodyKey(), $params, $locale))
            ->action(__('billing.mail.open_billing', [], $locale), url($this->url()))
            ->salutation(__('billing.mail.salutation', [], $locale));
    }
}
