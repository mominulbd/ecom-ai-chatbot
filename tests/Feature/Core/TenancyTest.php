<?php

declare(strict_types=1);

use App\Models\Contact;
use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\Route;
use Tests\Fixtures\CountContactsJob;

beforeEach(function (): void {
    $this->a = Workspace::factory()->create();
    $this->b = Workspace::factory()->create();
    Contact::factory()->for($this->a)->count(2)->create();
    Contact::factory()->for($this->b)->count(3)->create();
});

it('scopes tenant models to the current workspace', function (): void {
    CurrentWorkspace::set($this->a);
    expect(Contact::query()->count())->toBe(2);

    CurrentWorkspace::set($this->b);
    expect(Contact::query()->count())->toBe(3);
});

it('fails closed when no workspace is set', function (): void {
    CurrentWorkspace::clear();

    expect(Contact::query()->count())->toBe(0);
});

it('bypasses the scope only inside bypass()', function (): void {
    expect(CurrentWorkspace::bypass(fn () => Contact::query()->count()))->toBe(5)
        ->and(Contact::query()->count())->toBe(0);
});

it('can query another workspace explicitly with forWorkspace()', function (): void {
    CurrentWorkspace::set($this->a);

    expect(Contact::query()->forWorkspace($this->b)->count())->toBe(3);
});

it('auto-fills workspace_id on create', function (): void {
    CurrentWorkspace::set($this->a);

    $contact = Contact::query()->create(['display_name' => 'Rina']);

    expect($contact->workspace_id)->toBe($this->a->id);
});

it('refuses to create without a workspace or for another workspace', function (): void {
    CurrentWorkspace::clear();
    expect(fn () => Contact::query()->create(['display_name' => 'X']))->toThrow(LogicException::class);

    CurrentWorkspace::set($this->a);
    expect(fn () => Contact::query()->create(['display_name' => 'X', 'workspace_id' => $this->b->id]))->toThrow(LogicException::class);
});

it('restores the previous context after runAs()', function (): void {
    CurrentWorkspace::set($this->a);

    $count = CurrentWorkspace::runAs($this->b, fn (Workspace $ws) => Contact::query()->count());

    expect($count)->toBe(3)->and(CurrentWorkspace::id())->toBe($this->a->id);
});

it('returns 404 when route model binding hits another workspace', function (): void {
    Route::middleware(['web', 'auth', 'workspace'])->get('/_test/contacts/{contact}', fn (Contact $contact) => $contact->id);

    [$user] = $this->member(workspace: $this->a);
    $own = CurrentWorkspace::bypass(fn () => Contact::query()->where('workspace_id', $this->a->id)->first());
    $foreign = CurrentWorkspace::bypass(fn () => Contact::query()->where('workspace_id', $this->b->id)->first());

    $this->actingAs($user)->get("/_test/contacts/{$own->id}")->assertOk()->assertSee($own->id);
    $this->actingAs($user)->get("/_test/contacts/{$foreign->id}")->assertNotFound();
});

it('runs queued jobs inside the job workspace', function (): void {
    $job = new CountContactsJob;

    CurrentWorkspace::set($this->a);
    dispatch($job->forWorkspace($this->b));

    expect($job::$seen)->toBe(3)
        ->and($job::$workspace)->toBe($this->b->id)
        ->and(CurrentWorkspace::id())->toBe($this->a->id);
});

it('allocates per-workspace sequences starting at 1001 for orders', function (): void {
    expect($this->a->nextSequence('order'))->toBe(1001)
        ->and($this->a->nextSequence('order'))->toBe(1002)
        ->and($this->b->nextSequence('order'))->toBe(1001);
});
