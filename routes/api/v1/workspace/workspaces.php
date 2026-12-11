<?php

declare(strict_types=1);

use App\Http\Controllers\Api\V1\Workspace\InvitationController;
use App\Http\Controllers\Api\V1\Workspace\WorkspaceController;
use Illuminate\Support\Facades\Route;

// Work before the user has (or selects) a workspace.
Route::withoutMiddleware('workspace')->group(function (): void {
    Route::get('workspaces', [WorkspaceController::class, 'index'])->name('workspace.workspaces.index');
    Route::post('workspaces', [WorkspaceController::class, 'store'])->middleware('throttle:10,1')->name('workspace.workspaces.store');
    Route::post('workspaces/{workspace}/switch', [WorkspaceController::class, 'switch'])->whereUuid('workspace')->name('workspace.workspaces.switch');

    Route::get('invitations/{token}', [InvitationController::class, 'preview'])->where('token', '[A-Za-z0-9]{20,128}')->name('workspace.invitations.preview');
    Route::post('invitations/{token}/accept', [InvitationController::class, 'accept'])->where('token', '[A-Za-z0-9]{20,128}')->middleware('throttle:20,1')->name('workspace.invitations.accept');
    Route::post('invitations/{token}/decline', [InvitationController::class, 'decline'])->where('token', '[A-Za-z0-9]{20,128}')->middleware('throttle:20,1')->name('workspace.invitations.decline');
});

Route::get('workspace', [WorkspaceController::class, 'current'])->name('workspace.current');
Route::post('workspace/onboarding/complete', [WorkspaceController::class, 'completeOnboarding'])->name('workspace.onboarding.complete');
