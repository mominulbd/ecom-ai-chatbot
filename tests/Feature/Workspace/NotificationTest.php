<?php

declare(strict_types=1);

use App\Enums\MemberRole;
use App\Models\Channel;
use App\Models\Membership;
use App\Models\User;
use App\Models\Workspace;
use App\Notifications\ChannelNeedsReauthNotification;
use App\Notifications\InvitationAcceptedNotification;
use Illuminate\Notifications\DatabaseNotification;
use Illuminate\Notifications\Events\BroadcastNotificationCreated;
use Illuminate\Support\Facades\Event;
use Inertia\Testing\AssertableInertia as Assert;
use Laravel\Sanctum\Sanctum;

beforeEach(fn () => Event::fake([BroadcastNotificationCreated::class]));

function notifyAccepted(User $owner, Workspace $ws, User $member): void
{
    $membership = Membership::query()->where('workspace_id', $ws->id)->where('user_id', $member->id)->firstOrFail();
    (new InvitationAcceptedNotification($membership))->notifyMembers($ws, ['owner']);
}

it('stores workspace notifications for the targeted roles only', function (): void {
    [$owner, $ws] = $this->member();
    $agent = User::factory()->withWorkspace($ws, MemberRole::Agent)->create();
    $channel = $this->inWorkspace($ws, fn () => Channel::factory()->create());

    (new ChannelNeedsReauthNotification($channel))->notifyAdmins($ws);

    expect(DatabaseNotification::query()->where('notifiable_id', $owner->id)->where('workspace_id', $ws->id)->count())->toBe(1)
        ->and(DatabaseNotification::query()->where('notifiable_id', $agent->id)->count())->toBe(0);
});

it('lists notifications on the page and shares the unread counter', function (): void {
    [$owner, $ws] = $this->actingAsMember();
    notifyAccepted($owner, $ws, User::factory()->withWorkspace($ws, MemberRole::Agent)->create());

    $this->get(route('workspace.notifications.index'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->component('workspace/notifications/index')
            ->where('unread', 1)
            ->where('counters.notifications', 1)
            ->has('notifications.data', 1)
            ->where('notifications.data.0.kind', 'invite_accepted'));
});

it('marks one and all notifications read over the API', function (): void {
    [$owner, $ws] = $this->apiAsMember();
    notifyAccepted($owner, $ws, User::factory()->withWorkspace($ws, MemberRole::Agent)->create());
    notifyAccepted($owner, $ws, User::factory()->withWorkspace($ws, MemberRole::Agent)->create());

    $this->getJson(route('api.v1.workspace.notifications.unread-count'))->assertOk()->assertJsonPath('unread', 2);
    $id = DatabaseNotification::query()->where('notifiable_id', $owner->id)->value('id');
    $this->postJson(route('api.v1.workspace.notifications.read', $id))->assertOk();
    $this->getJson(route('api.v1.workspace.notifications.unread-count'))->assertJsonPath('unread', 1);
    $this->postJson(route('api.v1.workspace.notifications.read-all'))->assertSuccessful();
    $this->getJson(route('api.v1.workspace.notifications.unread-count'))->assertJsonPath('unread', 0);
});

it('hides notifications from other workspaces and other users', function (): void {
    [$owner, $ws] = $this->member();
    notifyAccepted($owner, $ws, User::factory()->withWorkspace($ws, MemberRole::Agent)->create());
    $id = DatabaseNotification::query()->where('notifiable_id', $owner->id)->value('id');

    // Same user, other workspace context.
    [, $other] = $this->member(MemberRole::Agent);
    $other->addMember($owner, MemberRole::Agent);
    $this->actingAs($owner)->withHeader('X-Workspace-Id', $other->id);
    Sanctum::actingAs($owner);
    $this->getJson(route('api.v1.workspace.notifications.index'))->assertOk()->assertJsonCount(0, 'data');
    $this->postJson(route('api.v1.workspace.notifications.read', $id))->assertNotFound();

    // Another user entirely.
    [$stranger] = $this->apiAsMember(MemberRole::Owner, $ws);
    $this->postJson(route('api.v1.workspace.notifications.read', $id))->assertNotFound();
});

it('respects a member turning off in-app notifications for an event', function (): void {
    [$owner, $ws] = $this->member();
    Membership::query()->where('workspace_id', $ws->id)->where('user_id', $owner->id)
        ->update(['notification_preferences' => json_encode(['events' => ['invite_accepted' => ['in_app' => false]]])]);

    notifyAccepted($owner, $ws, User::factory()->withWorkspace($ws, MemberRole::Agent)->create());

    expect(DatabaseNotification::query()->where('notifiable_id', $owner->id)->count())->toBe(0);
});
