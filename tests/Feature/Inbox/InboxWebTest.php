<?php

declare(strict_types=1);

use App\Enums\AiMode;
use App\Enums\ChannelType;
use App\Enums\MemberRole;
use App\Jobs\Ai\GenerateAiReply;
use App\Jobs\Channels\HideComment;
use App\Jobs\Channels\ReplyToComment;
use App\Jobs\Channels\SendOutboundMessage;
use App\Models\Channel;
use App\Models\Comment;
use App\Models\Contact;
use App\Models\Conversation;
use App\Models\Tag;
use App\Models\User;
use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\Bus;
use Inertia\Testing\AssertableInertia as Assert;

/* Web (Inertia) side of the inbox, comments and customers screens. */

beforeEach(function (): void {
    Bus::fake([SendOutboundMessage::class, ReplyToComment::class, HideComment::class, GenerateAiReply::class]);
});

function webConversation(Workspace $ws, array $attrs = []): Conversation
{
    return CurrentWorkspace::runAs($ws, fn () => Conversation::factory()->create($attrs));
}

it('renders the inbox with the selected thread and marks it read', function (): void {
    [, $ws] = $this->actingAsMember(MemberRole::Agent);
    $c = webConversation($ws, ['unread_count' => 3]);

    $this->get('/inbox')->assertOk()->assertInertia(fn (Assert $p) => $p->component('inbox/index')
        ->has('conversations.data', 1)->where('selected', null)->has('counts')->has('members')->where('can.assign_others', false));

    $this->get("/inbox/{$c->id}")->assertOk()->assertInertia(fn (Assert $p) => $p->component('inbox/index')
        ->where('selected.conversation.id', $c->id)->has('selected.messages.data')->has('selected.contact')->has('selected.templates'));
    expect($c->fresh()->unread_count)->toBe(0);
});

it('shares inbox and comments counters for the nav badges', function (): void {
    [, $ws] = $this->actingAsMember();
    webConversation($ws, ['unread_count' => 2]);

    $this->get('/inbox')->assertInertia(fn (Assert $p) => $p->where('counters.inbox', 1));
});

it('validates inbox filters', function (): void {
    $this->actingAsMember();
    $this->get('/inbox?view=bogus')->assertSessionHasErrors('view');
});

it('returns 404 for another workspace conversation, contact and comment', function (): void {
    $this->actingAsMember();
    $other = Workspace::factory()->create();
    $c = webConversation($other);
    $contact = CurrentWorkspace::runAs($other, fn () => Contact::factory()->create());

    $this->get("/inbox/{$c->id}")->assertNotFound();
    $this->post("/inbox/{$c->id}/takeover")->assertNotFound();
    $this->get("/customers/{$contact->id}")->assertNotFound();
    $this->patch("/customers/{$contact->id}", ['name' => 'x'])->assertNotFound();
});

it('takes over, sends, gives back and resolves from the web', function (): void {
    [$user, $ws] = $this->actingAsMember(MemberRole::Agent);
    $c = webConversation($ws, ['last_customer_message_at' => now()->subMinutes(5)]);

    $this->from("/inbox/{$c->id}")->post("/inbox/{$c->id}/takeover", ['assign_to_me' => true])->assertRedirect("/inbox/{$c->id}")->assertSessionHas('toast');
    expect($c->fresh()->ai_mode)->toBe(AiMode::Human)->and($c->fresh()->assignee_user_id)->toBe($user->id);

    $this->from("/inbox/{$c->id}")->post("/inbox/{$c->id}/messages", ['text' => 'জি আপু, স্টকে আছে'])->assertRedirect();
    Bus::assertDispatched(SendOutboundMessage::class);

    $this->from("/inbox/{$c->id}")->post("/inbox/{$c->id}/give-back")->assertRedirect();
    expect($c->fresh()->ai_mode)->toBe(AiMode::Ai);

    $this->from("/inbox/{$c->id}")->patch("/inbox/{$c->id}/status", ['status' => 'closed'])->assertRedirect();
    expect($c->fresh()->status->value)->toBe('closed');
});

it('rejects an empty web reply and a closed window', function (): void {
    [, $ws] = $this->actingAsMember(MemberRole::Agent);
    $c = webConversation($ws, ['last_customer_message_at' => now()->subDays(3)]);

    $this->from("/inbox/{$c->id}")->post("/inbox/{$c->id}/messages", ['text' => ''])->assertSessionHasErrors('text');
    $this->from("/inbox/{$c->id}")->post("/inbox/{$c->id}/messages", ['text' => 'hello'])->assertRedirect("/inbox/{$c->id}");
    Bus::assertNotDispatched(SendOutboundMessage::class);
});

it('stops agents assigning others, managing tags and exporting customers', function (): void {
    [, $ws] = $this->actingAsMember(MemberRole::Agent);
    $other = User::factory()->withWorkspace($ws, MemberRole::Agent)->create();
    $c = webConversation($ws);
    $tag = CurrentWorkspace::runAs($ws, fn () => Tag::query()->create(['name' => 'ভিআইপি']));

    $this->post("/inbox/{$c->id}/assign", ['assignee_id' => $other->id])->assertForbidden();
    $this->delete("/tags/{$tag->id}")->assertForbidden();
    $this->get('/customers/export')->assertForbidden();
});

it('renders customers list and profile and saves contact edits', function (): void {
    [, $ws] = $this->actingAsMember();
    $contact = CurrentWorkspace::runAs($ws, fn () => Contact::factory()->create(['display_name' => 'মাহমুদুল হক']));

    $this->get('/customers')->assertOk()->assertInertia(fn (Assert $p) => $p->component('inbox/customers/index')->has('contacts.data', 1)->has('stats')->where('can.export', true));
    $this->get("/customers/{$contact->id}")->assertOk()->assertInertia(fn (Assert $p) => $p->component('inbox/customers/show')->where('contact.id', $contact->id)->has('orders')->has('conversations'));

    $this->from("/customers/{$contact->id}")->patch("/customers/{$contact->id}", ['lead_stage' => 'repeat', 'custom_fields' => ['পাঞ্জাবির সাইজ' => 'XL']])->assertRedirect();
    expect($contact->fresh()->profile['lead_stage'] ?? null)->toBe('repeat');

    $this->from("/customers/{$contact->id}")->patch("/customers/{$contact->id}", ['phone' => '12345'])->assertSessionHasErrors('phone');
    $this->get('/customers/export')->assertOk();
});

it('renders comments and replies publicly from the web', function (): void {
    [, $ws] = $this->actingAsMember(MemberRole::Agent);
    $comment = CurrentWorkspace::runAs($ws, function () {
        $ch = Channel::factory()->type(ChannelType::FbComments)->create();

        return Comment::query()->create([
            'channel_id' => $ch->id, 'channel_type' => 'fb_comments', 'post_external_id' => 'p1', 'external_id' => 'c1',
            'author_external_id' => 'a1', 'author_name' => 'রাকিব', 'text' => 'দাম কত?', 'commented_at' => now()->subHour(),
        ]);
    });

    $this->get('/comments')->assertOk()->assertInertia(fn (Assert $p) => $p->component('inbox/comments/index')->has('comments.data', 1)->has('posts', 1)->has('stats'));
    $this->from('/comments')->post("/comments/{$comment->id}/reply", ['text' => 'ইনবক্স চেক করুন'])->assertRedirect('/comments');
    Bus::assertDispatched(ReplyToComment::class);
    $this->from('/comments')->post("/comments/{$comment->id}/reply", ['text' => ''])->assertSessionHasErrors('text');
});
