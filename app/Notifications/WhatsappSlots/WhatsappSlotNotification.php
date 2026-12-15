<?php

declare(strict_types=1);

namespace App\Notifications\WhatsappSlots;

use App\Enums\MemberRole;
use App\Models\Membership;
use App\Models\Workspace;
use App\Notifications\WorkspaceNotification;
use Illuminate\Notifications\Messages\MailMessage;

/**
 * WhatsApp onboarding slot notices: in-app (database + broadcast) and email, rendered in each user's locale.
 * Sent to the workspace owner and admins (the people who can connect channels), regardless of preferences:
 * a reservation is time-boxed and lost if nobody acts.
 */
abstract class WhatsappSlotNotification extends WorkspaceNotification
{
    public const array ROLES = [MemberRole::Owner, MemberRole::Admin];

    public function __construct(public readonly Workspace $workspace) {}

    public function kind(): string
    {
        return 'whatsapp_slot';
    }

    public function workspaceId(): string
    {
        return (string) $this->workspace->getKey();
    }

    public function url(): string
    {
        return '/channels?connect=whatsapp';
    }

    public function via(object $notifiable): array
    {
        return [...parent::via($notifiable), 'mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $locale = $notifiable->locale->value ?? app()->getLocale();
        $previous = app()->getLocale();
        app()->setLocale($locale);

        try {
            $params = self::renderParams($this->params());

            return (new MailMessage)
                ->subject(__($this->titleKey(), $params))
                ->greeting(__('whatsapp_slots.notifications.mail.greeting', ['name' => $notifiable->name ?? '']))
                ->line(__($this->bodyKey(), $params))
                ->action(__('whatsapp_slots.notifications.mail.action'), url($this->url()))
                ->salutation(__('whatsapp_slots.notifications.mail.salutation'));
        } finally {
            app()->setLocale($previous);
        }
    }

    /** Notify the owner and admins of the workspace. */
    public function send(): void
    {
        Membership::query()
            ->where('workspace_id', $this->workspace->getKey())
            ->whereIn('role', array_map(fn (MemberRole $r): string => $r->value, self::ROLES))
            ->with('user')
            ->get()
            ->each(fn (Membership $m) => $m->user->notify(clone $this));
    }
}
