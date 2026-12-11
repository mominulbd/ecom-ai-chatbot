<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Workspace;

use App\Actions\Workspace\Team\AcceptInvitation;
use App\Actions\Workspace\Team\DeclineInvitation;
use App\Actions\Workspace\Team\FindInvitationByToken;
use App\Enums\InvitationStatus;
use App\Exceptions\DomainException;
use App\Http\Controllers\Controller;
use App\Http\Resources\Workspace\InvitationPreviewResource;
use App\Models\Invitation;
use App\Support\Tenancy\CurrentWorkspace;
use App\Support\Tenancy\PendingInvitation;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Accept-invite page (Figma 01 Auth · Accept invite): `/invite/{token}` for guests and signed-in users.
 */
class InvitationController extends Controller
{
    public function show(Request $request, string $token, FindInvitationByToken $find): Response
    {
        $invitation = $find->handle($token);

        if ($invitation !== null && $request->user() === null) {
            // Carry the token through sign-in / sign-up (accepted by the AcceptPendingInvitation listener).
            PendingInvitation::put($token);
        }

        return Inertia::render('workspace/invite', [
            'token' => $token,
            'invitation' => $invitation === null ? null : InvitationPreviewResource::make($invitation)->resolve($request),
            'loginUrl' => route('login', ['invite' => $token]),
            'registerUrl' => route('register', ['invite' => $token]),
        ]);
    }

    public function accept(Request $request, string $token, FindInvitationByToken $find, AcceptInvitation $accept): RedirectResponse
    {
        $invitation = $find->handle($token) ?? throw DomainException::make('INVITATION_NOT_FOUND', __('workspace.invite.errors.not_found'), 404);

        $accept->handle($invitation, $request->user());

        return redirect()->route('dashboard')
            ->with('toast', __('workspace.invite.toasts.joined', ['workspace' => $invitation->workspace?->name]));
    }

    public function decline(Request $request, string $token, FindInvitationByToken $find, DeclineInvitation $decline): RedirectResponse
    {
        $invitation = $find->handle($token) ?? throw DomainException::make('INVITATION_NOT_FOUND', __('workspace.invite.errors.not_found'), 404);

        if (Str::lower($invitation->email) !== Str::lower((string) $request->user()?->email)) {
            throw DomainException::make('INVITATION_EMAIL_MISMATCH', __('workspace.invite.errors.email_mismatch', ['email' => $invitation->email]), 403);
        }

        $decline->handle($invitation);

        return redirect()->route('dashboard')->with('toast', ['type' => 'info', 'message' => __('workspace.invite.toasts.declined')]);
    }

    /** Accept by invitation id: the onboarding "you were invited" banner (the signed-in user's own invitation). */
    public function acceptOwn(Request $request, string $invitation, AcceptInvitation $accept): RedirectResponse
    {
        $model = CurrentWorkspace::bypass(fn () => Invitation::query()->with('workspace')
            ->whereKey($invitation)
            ->where('status', InvitationStatus::Pending)
            ->whereRaw('lower(email) = ?', [Str::lower($request->user()->email)])
            ->first()) ?? throw DomainException::make('INVITATION_NOT_FOUND', __('workspace.invite.errors.not_found'), 404);

        $accept->handle($model, $request->user());

        return redirect()->route('dashboard')
            ->with('toast', __('workspace.invite.toasts.joined', ['workspace' => $model->workspace?->name]));
    }
}
