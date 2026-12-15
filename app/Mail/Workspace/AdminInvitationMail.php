<?php

declare(strict_types=1);

namespace App\Mail\Workspace;

use App\Models\PlatformAdminInvitation;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Route;

/**
 * Admin console invite email (English) with the accept link `/admin-invite/{token}`.
 */
final class AdminInvitationMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public readonly PlatformAdminInvitation $invitation,
        public readonly string $token,
    ) {
        $this->locale('en');
    }

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: __('admin_admins.mail.subject', ['inviter' => $this->inviterName()]),
        );
    }

    public function content(): Content
    {
        return new Content(
            markdown: 'mail.admin.invitation',
            with: [
                'url' => Route::has('admin-invite.show') ? route('admin-invite.show', $this->token) : url('admin-invite/'.$this->token),
                'inviterName' => $this->inviterName(),
                'role' => __('admin_admins.roles.'.$this->invitation->role->value),
                'days' => PlatformAdminInvitation::TTL_DAYS,
            ],
        );
    }

    private function inviterName(): string
    {
        return $this->invitation->inviter->name ?? (string) config('app.name');
    }
}
