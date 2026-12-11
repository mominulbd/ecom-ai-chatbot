<?php

declare(strict_types=1);

use App\Models\Conversation;
use App\Models\User;
use Illuminate\Broadcasting\BroadcastManager;
use Illuminate\Support\Facades\Broadcast;
use Laravel\Sanctum\Sanctum;

beforeEach(function (): void {
    config([
        'broadcasting.default' => 'reverb',
        'broadcasting.connections.reverb.key' => 'key',
        'broadcasting.connections.reverb.secret' => 'secret',
        'broadcasting.connections.reverb.app_id' => 'app',
    ]);
    app()->forgetInstance(BroadcastManager::class);
    Broadcast::purge();
    require base_path('routes/channels.php');
});

it('authorizes conversation channels for members of its workspace only (bearer token)', function (): void {
    [$member, $ws] = $this->member();
    $conversation = Conversation::factory()->for($ws)->create();

    Sanctum::actingAs($member);
    $this->postJson('/api/v1/broadcasting/auth', ['socket_id' => '1234.5678', 'channel_name' => "private-conversation.{$conversation->id}"])
        ->assertOk()->assertJsonStructure(['auth']);
    $this->postJson('/api/v1/broadcasting/auth', ['socket_id' => '1234.5678', 'channel_name' => "private-workspace.{$ws->id}"])
        ->assertOk();

    Sanctum::actingAs(User::factory()->create());
    $this->postJson('/api/v1/broadcasting/auth', ['socket_id' => '1234.5678', 'channel_name' => "private-conversation.{$conversation->id}"])
        ->assertForbidden();
});

it('authorizes the personal user channel', function (): void {
    [$user] = $this->member();
    Sanctum::actingAs($user);

    $this->postJson('/api/v1/broadcasting/auth', ['socket_id' => '1.1', 'channel_name' => "private-user.{$user->id}"])->assertOk();
    $this->postJson('/api/v1/broadcasting/auth', ['socket_id' => '1.1', 'channel_name' => 'private-user.'.User::factory()->create()->id])->assertForbidden();
});
