<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Workspace;

use App\Actions\Workspace\CreateWorkspace;
use App\Exceptions\DomainException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Workspace\StoreWorkspaceRequest;
use App\Http\Resources\Core\WorkspaceResource;
use App\Models\Workspace;
use App\Support\Audit;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/**
 * Workspaces the signed-in user belongs to. List, create and switch work without `X-Workspace-Id`.
 *
 * @tags Workspaces
 */
class WorkspaceController extends Controller
{
    /**
     * List my workspaces.
     *
     * Every workspace the user is a member of, with the user's `role`, ordered by name.
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        return WorkspaceResource::collection($request->user()->workspaces()->orderBy('name')->get());
    }

    /**
     * Create a workspace.
     *
     * The user becomes its owner and it becomes the current workspace. Send as multipart to include a `logo`.
     */
    public function store(StoreWorkspaceRequest $request, CreateWorkspace $create): JsonResponse
    {
        $workspace = $create->handle($request->user(), $request->validated());

        return WorkspaceResource::make($request->user()->workspaces()->whereKey($workspace->getKey())->firstOrFail())
            ->response()
            ->setStatusCode(201);
    }

    /**
     * Current workspace.
     *
     * The workspace selected by `X-Workspace-Id` (or the user's current one), with the user's role.
     */
    public function current(): WorkspaceResource
    {
        return WorkspaceResource::make(CurrentWorkspace::get());
    }

    /**
     * Switch workspace.
     *
     * Makes the workspace the user's default (used when no `X-Workspace-Id` header is sent and on the web).
     */
    public function switch(Request $request, string $workspace): WorkspaceResource
    {
        $model = $request->user()->workspaces()->whereKey($workspace)->first()
            ?? throw DomainException::make('NOT_FOUND', __('workspace.team.errors.not_member'), 404);

        $request->user()->forceFill(['current_workspace_id' => $model->getKey()])->save();

        return WorkspaceResource::make($model);
    }

    /**
     * Mark onboarding complete.
     */
    public function completeOnboarding(): WorkspaceResource
    {
        /** @var Workspace $workspace */
        $workspace = CurrentWorkspace::get();

        if ($workspace->onboarded_at === null) {
            $workspace->forceFill(['onboarded_at' => now()])->save();
            Audit::record('workspace.onboarded', $workspace, workspaceId: $workspace->getKey());
        }

        return WorkspaceResource::make($workspace);
    }
}
