<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Workspace;

use App\Actions\Workspace\CreateWorkspace;
use App\Enums\InvitationStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Workspace\StoreWorkspaceRequest;
use App\Http\Resources\Core\WorkspaceResource;
use App\Http\Resources\Workspace\InvitationResource;
use App\Http\Resources\Workspace\TeamMemberResource;
use App\Models\Channel;
use App\Models\Invitation;
use App\Models\Membership;
use App\Models\User;
use App\Models\Workspace;
use App\Support\Audit;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Onboarding wizard (Figma 02 Onboarding): 1 welcome (language) → 2 business (creates the workspace)
 * → 3 invite teammates → 4 connect a channel → 5 done.
 *
 * GET /onboarding runs without the `workspace` middleware (users without a workspace land here).
 * `?new=1` starts a second workspace for a user who already has one.
 */
class OnboardingController extends Controller
{
    public const int TOTAL_STEPS = 5;

    public function show(Request $request): Response|RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        $workspace = $this->currentWorkspace($user);
        $creatingNew = $request->boolean('new');

        if ($workspace !== null && ! $creatingNew) {
            $step = (int) $request->query('step', $workspace->onboarded_at === null ? 3 : 5);

            if ($workspace->onboarded_at !== null && ! $request->has('step')) {
                return to_route('dashboard');
            }

            return $this->render($request, $user, $workspace, max(3, min(self::TOTAL_STEPS, $step)));
        }

        $step = (int) $request->query('step', 1);

        return $this->render($request, $user, null, max(1, min(2, $step)));
    }

    public function store(StoreWorkspaceRequest $request, CreateWorkspace $create): RedirectResponse
    {
        $workspace = $create->handle($request->user(), $request->validated());

        return to_route('onboarding', ['step' => 3])
            ->with('toast', __('workspace.onboarding.toasts.created', ['name' => $workspace->name]));
    }

    /** Finish onboarding (route inside the workspace group). */
    public function complete(Request $request): RedirectResponse
    {
        $workspace = CurrentWorkspace::get();

        if ($workspace->onboarded_at === null) {
            $workspace->forceFill(['onboarded_at' => now()])->save();
            Audit::record('workspace.onboarded', $workspace, workspaceId: $workspace->getKey());
        }

        return to_route('dashboard')->with('toast', __('workspace.onboarding.toasts.done'));
    }

    private function render(Request $request, User $user, ?Workspace $workspace, int $step): Response
    {
        $props = [
            'step' => $step,
            'totalSteps' => self::TOTAL_STEPS,
            'workspace' => $workspace === null ? null : WorkspaceResource::make($workspace)->resolve($request),
            'businessTypes' => StoreWorkspaceRequest::BUSINESS_TYPES,
            'districts' => StoreWorkspaceRequest::DISTRICTS,
            'hasOtherWorkspaces' => $user->memberships()->exists(),
            'pendingInvitation' => fn () => $this->pendingInvitationFor($user),
            'channelsUrl' => Route::has('channels.index') ? route('channels.index') : url('/channels'),
            'tutorialsUrl' => Route::has('workspace.tutorials.index') ? route('workspace.tutorials.index') : url('/tutorials'),
        ];

        if ($workspace !== null) {
            CurrentWorkspace::runAs($workspace, function () use (&$props, $workspace, $user): void {
                $role = $user->roleIn($workspace);
                $props['canManageTeam'] = $role?->canManageTeam() ?? false;
                $props['members'] = TeamMemberResource::collection(
                    Membership::query()->where('workspace_id', $workspace->getKey())->with('user')->orderBy('created_at')->get()
                )->resolve();
                $props['invitations'] = InvitationResource::collection(
                    Invitation::query()->where('status', InvitationStatus::Pending)->latest()->get()
                )->resolve();
                $props['channels'] = Channel::query()->orderBy('created_at')->get(['id', 'type', 'name', 'status'])
                    ->map(fn (Channel $c): array => ['id' => $c->id, 'type' => $c->type->value, 'name' => $c->name, 'status' => $c->status->value])
                    ->all();
            });
        }

        return Inertia::render('workspace/onboarding', $props);
    }

    private function currentWorkspace(User $user): ?Workspace
    {
        $memberships = $user->memberships()->with('workspace')->get()->filter(fn (Membership $m): bool => $m->workspace !== null);

        $membership = $memberships->firstWhere('workspace_id', $user->current_workspace_id)
            ?? $memberships->sortBy('created_at')->first();

        return $membership?->workspace;
    }

    /**
     * A pending invitation for the user's email (so a new user who was invited can join instead of creating one).
     *
     * @return array{id: string, workspace: string, inviter: string|null, role: string}|null
     */
    private function pendingInvitationFor(User $user): ?array
    {
        $invitation = CurrentWorkspace::bypass(fn () => Invitation::query()
            ->with(['workspace:id,name', 'inviter:id,name'])
            ->whereRaw('lower(email) = ?', [mb_strtolower($user->email)])
            ->where('status', InvitationStatus::Pending)
            ->where('expires_at', '>', now())
            ->latest()
            ->first());

        if ($invitation === null || $invitation->workspace === null) {
            return null;
        }

        return [
            'id' => $invitation->id,
            'workspace' => $invitation->workspace->name,
            'inviter' => $invitation->inviter?->name,
            'role' => $invitation->role->value,
        ];
    }
}
