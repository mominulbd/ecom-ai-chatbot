<?php

declare(strict_types=1);

use App\Models\User;
use Illuminate\Support\Facades\Route;
use Inertia\Response;
use Inertia\Testing\AssertableInertia as Assert;

beforeEach(function (): void {
    config(['app.debug' => false]);

    Route::middleware('web')->group(function (): void {
        Route::get('/__ws4/forbidden', fn () => abort(403));
        Route::get('/__ws4/boom', fn () => throw new RuntimeException('boom'));
        Route::get('/__ws4/down', fn () => abort(503));
        Route::post('/__ws4/boom', fn () => throw new RuntimeException('boom'));
    });
});

it('renders the Inertia error page for browser requests', function (string $uri, int $status): void {
    $this->get($uri)
        ->assertStatus($status)
        ->assertInertia(fn (Assert $page) => $page
            ->component('workspace/errors/error')
            ->where('status', $status)
            ->has('support_email'));
})->with([
    'not found' => ['/__ws4/definitely-missing', 404],
    'forbidden' => ['/__ws4/forbidden', 403],
    'server error' => ['/__ws4/boom', 500],
    'maintenance' => ['/__ws4/down', 503],
]);

it('renders the error page inside the app for signed-in users', function (): void {
    $this->actingAs(User::factory()->withWorkspace()->create());

    $this->get('/__ws4/forbidden')->assertForbidden()
        ->assertInertia(fn (Assert $page) => $page->component('workspace/errors/error')->where('status', 403));
});

it('keeps JSON errors for API requests', function (): void {
    $this->getJson('/api/v1/__ws4-missing')->assertNotFound()->assertJsonStructure(['code', 'message']);
    $this->getJson('/__ws4/boom')->assertStatus(500)->assertJsonPath('code', 'SERVER_ERROR');
});

it('does not render the error page for non-GET requests', function (): void {
    $response = $this->post('/__ws4/boom');

    expect($response->headers->get('X-Inertia'))->toBeNull();
});

it('keeps the framework debug page when APP_DEBUG is on', function (): void {
    config(['app.debug' => true]);

    $response = $this->get('/__ws4/definitely-missing')->assertNotFound();

    expect($response->original)->not->toBeInstanceOf(Response::class);
    expect((string) $response->getContent())->not->toContain('workspace/errors/error');
});
