<?php

declare(strict_types=1);

namespace App\Mail\Workspace;

use App\Actions\Workspace\Team\TeamRules;
use App\Models\Invitation;
use App\Models\Workspace;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

/**
 * Team invitation email with the accept link `/invite/{token}` (in the workspace's default language).
 */
final class InvitationMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public readonly Invitation $invitation,
        public readonly Workspace $workspace,
        public readonly string $token,
    ) {
        $this->locale($workspace->default_locale ?: 'bn');
    }

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: __('workspace.invite.mail.subject', [
                'inviter' => $this->invitation->inviter->name ?? config('app.name'),
                'workspace' => $this->workspace->name,
            ]),
        );
    }

    public function content(): Content
    {
        return new Content(
            markdown: 'mail.workspace.invitation',
            with: [
                'url' => route('invitations.show', $this->token),
                'inviterName' => $this->invitation->inviter->name ?? config('app.name'),
                'workspaceName' => $this->workspace->name,
                'role' => __('workspace.team.roles.'.$this->invitation->role->value),
                'days' => TeamRules::INVITATION_TTL_DAYS,
            ],
        );
    }
}
