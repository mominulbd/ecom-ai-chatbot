<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Core;

use App\Exceptions\DomainException;
use App\Http\Controllers\Controller;
use App\Models\Workspace;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class SwitchWorkspaceController extends Controller
{
    /**
     * Make another workspace (of which the user is a member) the current one.
     */
    public function __invoke(Request $request, Workspace $workspace): RedirectResponse
    {
        $user = $request->user();

        if (! $user->isMemberOf($workspace)) {
            throw DomainException::make('WORKSPACE_FORBIDDEN', __('You are not a member of this workspace.'), 403);
        }

        $user->forceFill(['current_workspace_id' => $workspace->getKey()])->save();

        return to_route('dashboard');
    }
}
