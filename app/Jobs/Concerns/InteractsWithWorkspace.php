<?php

declare(strict_types=1);

namespace App\Jobs\Concerns;

use App\Jobs\Middleware\WithWorkspaceContext;
use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;

/**
 * For queued jobs that act inside one workspace.
 *
 *     final class GenerateAiReply implements ShouldQueue
 *     {
 *         use Queueable, InteractsWithWorkspace;
 *
 *         public function __construct(string $workspaceId, public string $conversationId)
 *         {
 *             $this->workspaceId = $workspaceId;      // or: $this->forWorkspace($workspace)
 *         }
 *
 *         public function handle(): void { $ws = CurrentWorkspace::get(); ... }   // context is already set
 *     }
 *
 * The context is applied by the WithWorkspaceContext job middleware (and restored afterwards, which also
 * keeps sync-queue jobs from leaking context into the dispatching request). If your job defines its
 * own middleware(), merge `$this->workspaceMiddleware()` into it.
 */
trait InteractsWithWorkspace
{
    public string $workspaceId;

    public function forWorkspace(Workspace|string $workspace): static
    {
        $this->workspaceId = $workspace instanceof Workspace ? $workspace->getKey() : $workspace;

        return $this;
    }

    /**
     * @return list<object>
     */
    public function middleware(): array
    {
        return $this->workspaceMiddleware();
    }

    /**
     * @return list<object>
     */
    public function workspaceMiddleware(): array
    {
        return [new WithWorkspaceContext];
    }

    public function workspace(): Workspace
    {
        return CurrentWorkspace::get();
    }
}
