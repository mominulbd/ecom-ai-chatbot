<?php

declare(strict_types=1);

use App\Exceptions\DomainException;
use Illuminate\Support\Facades\Route;

beforeEach(function (): void {
    Route::middleware('api')->get('/api/v1/_test/domain', fn () => throw DomainException::make('ORDER_LOCKED', 'Order is locked.', 409));
    Route::middleware('api')->get('/api/v1/_test/crash', fn () => throw new RuntimeException('secret detail'));
    Route::middleware('api')->get('/api/v1/_test/forbidden', fn () => abort(403));
    Route::middleware('web')->post('/_test/domain', fn () => throw DomainException::make('ORDER_LOCKED', 'Order is locked.', 409, ['status' => ['Locked']]));
});

it('renders domain exceptions as {message, code}', function (): void {
    $this->getJson('/api/v1/_test/domain')->assertStatus(409)->assertExactJson(['message' => 'Order is locked.', 'code' => 'ORDER_LOCKED']);
});

it('renders 401, 403 and 404 with stable codes', function (): void {
    $this->getJson('/api/v1/auth/me')->assertStatus(401)->assertJsonPath('code', 'UNAUTHENTICATED');
    $this->getJson('/api/v1/_test/forbidden')->assertStatus(403)->assertJsonPath('code', 'FORBIDDEN');
    $this->getJson('/api/v1/nope')->assertStatus(404)->assertExactJson(['message' => 'Not found.', 'code' => 'NOT_FOUND']);
});

it('hides server error details when debug is off', function (): void {
    config(['app.debug' => false]);

    $this->getJson('/api/v1/_test/crash')->assertStatus(500)->assertJsonPath('code', 'SERVER_ERROR')->assertJsonMissing(['message' => 'secret detail']);
});

it('answers JSON even without an Accept header on api/*', function (): void {
    $this->get('/api/v1/_test/domain')->assertStatus(409)->assertJsonPath('code', 'ORDER_LOCKED');
});

it('turns domain exceptions into a flash toast for web mutations', function (): void {
    $this->from('/somewhere')->post('/_test/domain')
        ->assertRedirect('/somewhere')
        ->assertSessionHas('toast', ['type' => 'error', 'message' => 'Order is locked.', 'code' => 'ORDER_LOCKED'])
        ->assertSessionHasErrors('status');
});
