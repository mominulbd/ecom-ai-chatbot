<?php

declare(strict_types=1);

use App\Http\Controllers\Web\Workspace\InvitationController;
use App\Http\Controllers\Web\Workspace\OnboardingController;
use Illuminate\Support\Facades\Route;

// Onboarding (replaces core's placeholder `onboarding`): signed in, no workspace required.
Route::middleware(['auth', 'verified'])->group(function (): void {
    Route::get('onboarding', [OnboardingController::class, 'show'])->name('onboarding');
    Route::post('onboarding/workspace', [OnboardingController::class, 'store'])
        ->middleware('throttle:10,1')
        ->name('onboarding.workspace.store');
});

// Invitation links (/invite/{token}): guests see the invitation and are sent to sign in / sign up.
Route::get('invite/{token}', [InvitationController::class, 'show'])
    ->where('token', '[A-Za-z0-9]{20,128}')
    ->middleware('throttle:30,1')
    ->name('invitations.show');

Route::middleware(['auth', 'throttle:20,1'])->group(function (): void {
    Route::post('invite/{token}/accept', [InvitationController::class, 'accept'])->name('invitations.accept');
    Route::post('invite/{token}/decline', [InvitationController::class, 'decline'])->name('invitations.decline');
    Route::post('invitations/{invitation}/accept', [InvitationController::class, 'acceptOwn'])
        ->whereUuid('invitation')
        ->name('invitations.accept-own');
});
