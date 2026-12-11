<?php

declare(strict_types=1);

namespace Tests;

use App\Enums\MemberRole;
use App\Models\User;
use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Laravel\Fortify\Features;
use Laravel\Sanctum\Sanctum;

abstract class TestCase extends BaseTestCase
{
    protected function skipUnlessFortifyHas(string $feature, ?string $message = null): void
    {
        if (! Features::enabled($feature)) {
            $this->markTestSkipped($message ?? "Fortify feature [{$feature}] is not enabled.");
        }
    }

    /**
     * A user who is a member (with $role) of $workspace (a new workspace by default), whose current
     * workspace it is.
     *
     * @return array{0: User, 1: Workspace}
     */
    protected function member(MemberRole $role = MemberRole::Owner, ?Workspace $workspace = null): array
    {
        $workspace ??= Workspace::factory()->create();
        $user = User::factory()->withWorkspace($workspace, $role)->create();

        return [$user->fresh(), $workspace];
    }

    /**
     * Web session as a member of a workspace.
     *
     * @return array{0: User, 1: Workspace}
     */
    protected function actingAsMember(MemberRole $role = MemberRole::Owner, ?Workspace $workspace = null): array
    {
        [$user, $workspace] = $this->member($role, $workspace);
        $this->actingAs($user);

        return [$user, $workspace];
    }

    /**
     * Sanctum bearer auth + X-Workspace-Id header for API tests.
     *
     * @return array{0: User, 1: Workspace}
     */
    protected function apiAsMember(MemberRole $role = MemberRole::Owner, ?Workspace $workspace = null): array
    {
        [$user, $workspace] = $this->member($role, $workspace);
        Sanctum::actingAs($user);
        $this->withHeader('X-Workspace-Id', $workspace->id);

        return [$user, $workspace];
    }

    /**
     * Run test setup code inside a workspace (tenant factories/queries need a context).
     *
     * @template T
     *
     * @param  callable(Workspace): T  $callback
     * @return T
     */
    protected function inWorkspace(Workspace $workspace, callable $callback): mixed
    {
        return CurrentWorkspace::runAs($workspace, $callback(...));
    }
}
