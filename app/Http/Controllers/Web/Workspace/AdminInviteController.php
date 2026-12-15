<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Workspace;

use App\Actions\Workspace\Admin\Admins\AcceptAdminInvite;
use App\Enums\InvitationStatus;
use App\Exceptions\DomainException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Workspace\Admin\Admins\AcceptAdminInviteRequest;
use App\Models\PlatformAdminInvitation;
use App\Models\User;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Accept an admin console invite: `/admin-invite/{token}` (guests and signed-in users, outside /admin).
 */
class AdminInviteController extends Controller
{
    public function show(Request $request, string $token): Response
    {
        $invitation = CurrentWorkspace::bypass(fn () => PlatformAdminInvitation::findByToken($token));
        /** @var User|null $user */
        $user = $request->user();

        $accountExists = $invitation !== null
            && User::query()->whereRaw('lower(email) = ?', [Str::lower($invitation->email)])->exists();

        $state = match (true) {
            $invitation === null, $invitation->status === InvitationStatus::Canceled, $invitation->status === InvitationStatus::Rejected => 'invalid',
            $invitation->status === InvitationStatus::Accepted => 'accepted',
            $invitation->isExpired() => 'expired',
            $user !== null && Str::lower($user->email) !== Str::lower($invitation->email) => 'other_account',
            $user === null && $accountExists => 'sign_in',
            default => 'valid',
        };

        if ($state === 'sign_in') {
            // Come back here after signing in.
            $request->session()->put('url.intended', $request->fullUrl());
        }

        return Inertia::render('admin-invite/accept', [
            'token' => $token,
            'state' => $state,
            'invitation' => $invitation === null || $state === 'invalid' ? null : [
                'email' => $invitation->email,
                'role' => $invitation->role->value,
                'role_label' => __('admin_admins.roles.'.$invitation->role->value),
                'inviter' => $invitation->inviter?->name,
                'expires_at' => $invitation->expires_at->toIso8601String(),
            ],
            'current_user' => $user === null ? null : ['name' => $user->name, 'email' => $user->email],
            'loginUrl' => route('login'),
            'acceptUrl' => route('admin-invite.accept', $token),
            'logoutUrl' => route('logout'),
        ]);
    }

    public function accept(AcceptAdminInviteRequest $request, string $token, AcceptAdminInvite $accept): RedirectResponse
    {
        $invitation = CurrentWorkspace::bypass(fn () => PlatformAdminInvitation::findByToken($token))
            ?? throw DomainException::make('INVITE_INVALID', __('admin_admins.errors.invite_invalid'), 404);

        /** @var User|null $current */
        $current = $request->user();
        $user = CurrentWorkspace::bypass(fn () => $accept->handle($invitation, $current, $request->only(['name', 'password'])));

        if ($current === null) {
            Auth::login($user);
            $request->session()->regenerate();
        }

        return redirect()->route('admin.overview')
            ->with('toast', __('admin_admins.toasts.accepted', ['name' => $user->name]));
    }
}
