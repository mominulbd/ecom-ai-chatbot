<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Workspace;

use App\Actions\Workspace\Team\AcceptInvitation;
use App\Actions\Workspace\Team\DeclineInvitation;
use App\Actions\Workspace\Team\FindInvitationByToken;
use App\Actions\Workspace\Team\InviteMembers;
use App\Actions\Workspace\Team\ResendInvitation;
use App\Actions\Workspace\Team\RevokeInvitation;
use App\Enums\InvitationStatus;
use App\Exceptions\DomainException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Workspace\InviteMembersRequest;
use App\Http\Resources\Core\WorkspaceResource;
use App\Http\Resources\Workspace\InvitationPreviewResource;
use App\Http\Resources\Workspace\InvitationResource;
use App\Models\Invitation;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;

/**
 * Team invitations. Preview / accept / decline by token work without `X-Workspace-Id`.
 *
 * @tags Team
 */
class InvitationController extends Controller
{
    /**
     * List pending invitations.
     *
     * Owner and admin only. Expired ones are included with `status: expired` until revoked or resent.
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        Gate::authorize('manage-team');

        return InvitationResource::collection(
            Invitation::query()->where('status', InvitationStatus::Pending)->with('inviter:id,name')
                ->orderByDesc('created_at')->orderByDesc('id')
                ->cursorPaginate(min(max((int) $request->query('per_page', 30), 1), 100))
        );
    }

    /**
     * Invite members.
     *
     * Sends an email with an accept link to each address. Re-inviting an email replaces its pending invitation.
     */
    public function store(InviteMembersRequest $request, InviteMembers $invite): JsonResponse
    {
        $invitations = $invite->handle(CurrentWorkspace::get(), $request->user(), $request->emails(), $request->role());

        return InvitationResource::collection($invitations)->response()->setStatusCode(201);
    }

    /**
     * Resend an invitation.
     *
     * New link, new 7-day expiry. At most once per minute (429 `RATE_LIMITED`).
     */
    public function resend(Request $request, Invitation $invitation, ResendInvitation $resend): InvitationResource
    {
        Gate::authorize('manage-team');

        return InvitationResource::make($resend->handle(CurrentWorkspace::get(), $request->user(), $invitation));
    }

    /**
     * Revoke an invitation.
     */
    public function destroy(Invitation $invitation, RevokeInvitation $revoke): Response
    {
        Gate::authorize('manage-team');
        $revoke->handle($invitation);

        return response()->noContent();
    }

    /**
     * Preview an invitation by token.
     *
     * `state`: valid | expired | accepted | already_member | other_account (signed in with a different email).
     */
    public function preview(Request $request, string $token, FindInvitationByToken $find): InvitationPreviewResource
    {
        return InvitationPreviewResource::make($this->findOrFail($find, $token));
    }

    /**
     * Accept an invitation by token.
     *
     * The account email must match the invited email (403 `INVITATION_EMAIL_MISMATCH`). Returns the joined workspace.
     */
    public function accept(Request $request, string $token, FindInvitationByToken $find, AcceptInvitation $accept): WorkspaceResource
    {
        $membership = $accept->handle($this->findOrFail($find, $token), $request->user());

        return WorkspaceResource::make($request->user()->workspaces()->whereKey($membership->workspace_id)->firstOrFail());
    }

    /**
     * Decline an invitation by token.
     */
    public function decline(Request $request, string $token, FindInvitationByToken $find, DeclineInvitation $decline): Response
    {
        $invitation = $this->findOrFail($find, $token);

        if (Str::lower($invitation->email) !== Str::lower($request->user()->email)) {
            throw DomainException::make('INVITATION_EMAIL_MISMATCH', __('workspace.invite.errors.email_mismatch', ['email' => $invitation->email]), 403);
        }

        $decline->handle($invitation);

        return response()->noContent();
    }

    private function findOrFail(FindInvitationByToken $find, string $token): Invitation
    {
        return $find->handle($token) ?? throw DomainException::make('INVITATION_NOT_FOUND', __('workspace.invite.errors.not_found'), 404);
    }
}
