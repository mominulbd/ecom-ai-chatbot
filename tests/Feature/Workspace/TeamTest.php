<?php

declare(strict_types=1);

use App\Enums\InvitationStatus;
use App\Enums\MemberRole;
use App\Mail\Workspace\InvitationMail;
use App\Models\Conversation;
use App\Models\Invitation;
use App\Models\Membership;
use App\Models\User;
use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\Mail;
use Inertia\Testing\AssertableInertia as Assert;

beforeEach(fn () => Mail::fake());

function pendingInvite(Workspace $ws, string $email = 'new@example.test', array $attrs = []): Invitation
{
    return CurrentWorkspace::runAs($ws, fn () => Invitation::query()->create([
        'email' => $email,
        'role' => MemberRole::Agent,
        'token' => hash('sha256', 'tok-'.$email),
        'status' => InvitationStatus::Pending,
        'expires_at' => now()->addDays(7),
        ...$attrs,
    ]));
}

function membershipOf(User $user, Workspace $ws): Membership
{
    return Membership::query()->where('workspace_id', $ws->id)->where('user_id', $user->id)->firstOrFail();
}

it('renders the team page with members, invitations and summary', function (): void {
    [$owner, $ws] = $this->actingAsMember();
    User::factory()->withWorkspace($ws, MemberRole::Agent)->create();
    pendingInvite($ws);

    $this->get(route('workspace.team.index'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->component('workspace/team/index')
            ->has('members.data', 2)
            ->has('invitations.data', 1)
            ->where('summary.members', 2)
            ->where('can.manage', true)
            ->where('can.owner', true));
});

it('invites members by email and mails them', function (): void {
    [, $ws] = $this->actingAsMember();

    $this->post(route('workspace.team.invitations.store'), ['emails' => 'a@example.test, b@example.test', 'role' => 'agent'])
        ->assertRedirect()->assertSessionHasNoErrors();

    Mail::assertSent(InvitationMail::class, 2);
    expect(CurrentWorkspace::runAs($ws, fn () => Invitation::query()->where('status', InvitationStatus::Pending)->count()))->toBe(2);
});

it('validates invitation emails and role', function (): void {
    $this->actingAsMember();

    $this->post(route('workspace.team.invitations.store'), ['emails' => 'not-an-email', 'role' => 'owner'])
        ->assertSessionHasErrors(['emails.0', 'role']);
    Mail::assertNothingSent();
});

it('refuses to invite someone already in the workspace', function (): void {
    [, $ws] = $this->apiAsMember();
    $member = User::factory()->withWorkspace($ws, MemberRole::Agent)->create();

    $this->postJson(route('api.v1.workspace.team.invitations.store'), ['emails' => [$member->email], 'role' => 'agent'])
        ->assertStatus(409)->assertJsonPath('code', 'ALREADY_MEMBER');
});

it('denies agents from inviting', function (): void {
    $this->actingAsMember(MemberRole::Agent);

    $this->post(route('workspace.team.invitations.store'), ['emails' => 'x@example.test', 'role' => 'agent'])->assertForbidden();
    Mail::assertNothingSent();
});

it('stops admins from removing other admins', function (): void {
    [, $ws] = $this->apiAsMember(MemberRole::Admin);
    $otherAdmin = User::factory()->withWorkspace($ws, MemberRole::Admin)->create();

    $this->deleteJson(route('api.v1.workspace.team.members.destroy', membershipOf($otherAdmin, $ws)->id))
        ->assertForbidden()->assertJsonPath('code', 'ADMIN_PROTECTED');
});

it('resends and revokes an invitation', function (): void {
    [, $ws] = $this->actingAsMember();
    $invite = pendingInvite($ws);
    $invite->forceFill(['updated_at' => now()->subMinutes(5)])->saveQuietly();

    $this->post(route('workspace.team.invitations.resend', $invite))->assertRedirect()->assertSessionHasNoErrors();
    Mail::assertSent(InvitationMail::class, 1);

    $this->delete(route('workspace.team.invitations.destroy', $invite))->assertRedirect();
    expect($invite->fresh()->status)->toBe(InvitationStatus::Canceled);
});

it('throttles resending within a minute', function (): void {
    [, $ws] = $this->apiAsMember();
    $invite = pendingInvite($ws);

    $this->postJson(route('api.v1.workspace.team.invitations.resend', $invite))->assertStatus(429);
});

it('changes a member role and blocks changing the owner', function (): void {
    [$owner, $ws] = $this->apiAsMember();
    $agent = User::factory()->withWorkspace($ws, MemberRole::Agent)->create();

    $this->patchJson(route('api.v1.workspace.team.members.update', membershipOf($agent, $ws)->id), ['role' => 'admin'])
        ->assertOk()->assertJsonPath('data.role', 'admin');
    $this->patchJson(route('api.v1.workspace.team.members.update', membershipOf($owner, $ws)->id), ['role' => 'agent'])
        ->assertStatus(403);
});

it('removes a member and lets members leave', function (): void {
    [, $ws] = $this->actingAsMember();
    $agent = User::factory()->withWorkspace($ws, MemberRole::Agent)->create();
    $other = User::factory()->withWorkspace($ws, MemberRole::Agent)->create();

    $this->delete(route('workspace.team.members.destroy', membershipOf($agent, $ws)->id))->assertRedirect();
    expect($ws->members()->whereKey($agent->id)->exists())->toBeFalse();

    $this->actingAs($other)->post(route('workspace.team.leave'))->assertRedirect(route('dashboard'));
    expect($ws->members()->whereKey($other->id)->exists())->toBeFalse();
});

it('does not let the owner leave', function (): void {
    $this->apiAsMember();

    $this->postJson(route('api.v1.workspace.team.leave'))->assertStatus(409)->assertJsonPath('code', 'OWNER_CANNOT_LEAVE');
});

it('transfers ownership after confirming the workspace name', function (): void {
    [$owner, $ws] = $this->actingAsMember();
    $admin = User::factory()->withWorkspace($ws, MemberRole::Admin)->create();
    $target = membershipOf($admin, $ws);

    $this->post(route('workspace.team.transfer'), ['member_id' => $target->id, 'confirm_name' => 'wrong'])
        ->assertSessionHasErrors('confirm_name');

    $this->post(route('workspace.team.transfer'), ['member_id' => $target->id, 'confirm_name' => $ws->name])->assertRedirect();
    expect(membershipOf($admin, $ws)->role)->toBe(MemberRole::Owner)
        ->and(membershipOf($owner, $ws)->role)->toBe(MemberRole::Admin)
        ->and($ws->fresh()->owner_id)->toBe($admin->id);
});

it('denies admins from transferring ownership', function (): void {
    [, $ws] = $this->actingAsMember(MemberRole::Admin);
    $agent = User::factory()->withWorkspace($ws, MemberRole::Agent)->create();

    $this->post(route('workspace.team.transfer'), ['member_id' => membershipOf($agent, $ws)->id, 'confirm_name' => $ws->name])->assertForbidden();
});

it('returns 404 for members and invitations of another workspace', function (): void {
    [, $ws] = $this->actingAsMember();
    [$stranger, $otherWs] = $this->member(MemberRole::Agent);
    $foreignInvite = pendingInvite($otherWs);

    $this->delete(route('workspace.team.members.destroy', membershipOf($stranger, $otherWs)->id))->assertNotFound();
    $this->delete(route('workspace.team.invitations.destroy', $foreignInvite))->assertNotFound();
    expect($foreignInvite->fresh()->status)->toBe(InvitationStatus::Pending);
});

it('lists members and invitations over the API', function (): void {
    [, $ws] = $this->apiAsMember();
    pendingInvite($ws);

    $this->getJson(route('api.v1.workspace.team.members.index'))->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('summary.pending_invitations', 1);
    $this->getJson(route('api.v1.workspace.team.invitations.index'))->assertOk()->assertJsonCount(1, 'data');
});

it('counts chats handled today per member', function (): void {
    [$owner, $ws] = $this->actingAsMember();
    $this->inWorkspace($ws, fn () => Conversation::factory()->count(2)->create(['assignee_user_id' => $owner->id, 'last_message_at' => now()]));

    $this->get(route('workspace.team.index'))
        ->assertInertia(fn (Assert $page) => $page->where('members.data.0.chats_today', 2));
});
