<?php

declare(strict_types=1);

namespace App\Listeners\Workspace;

use App\Actions\Workspace\Team\AcceptInvitation;
use App\Exceptions\DomainException;
use App\Models\Invitation;
use App\Models\User;
use App\Support\Tenancy\PendingInvitation;
use Illuminate\Auth\Events\Login;
use Illuminate\Auth\Events\Registered;
use Illuminate\Support\Facades\Log;

/**
 * After sign-up / sign-in, accept the invitation carried from `/invite/{token}` (PendingInvitation in the
 * session, or `invite_token` posted with a registration) when it was sent to this user's email.
 * Mismatched or expired invitations are ignored; the invite page explains them.
 */
final class AcceptPendingInvitation
{
    public function __construct(private readonly AcceptInvitation $accept) {}

    public function handle(Login|Registered $event): void
    {
        $user = $event->user;

        if (! $user instanceof User) {
            return;
        }

        $invitation = PendingInvitation::pull() ?? $this->fromRequest();

        if ($invitation === null || mb_strtolower($invitation->email) !== mb_strtolower($user->email)) {
            return;
        }

        try {
            $this->accept->handle($invitation, $user);
        } catch (DomainException $e) {
            Log::info('Pending invitation not accepted', ['code' => $e->errorCode, 'invitation' => $invitation->id]);
        }
    }

    private function fromRequest(): ?Invitation
    {
        $token = request()->input('invite_token');

        return is_string($token) && $token !== '' ? Invitation::findPendingByToken($token) : null;
    }
}
