<?php

declare(strict_types=1);

use App\Http\Controllers\Web\Workspace\OnboardingController;
use App\Http\Controllers\Web\Workspace\TeamController;
use App\Models\Membership;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\Route;

// {teamMember}: a membership of the current workspace (workspace_user is not tenant-scoped, so scope it here).
Route::bind('teamMember', fn (string $value): Membership => Membership::query()
    ->where('workspace_id', CurrentWorkspace::id())
    ->with('user')
    ->findOrFail($value));

Route::prefix('team')->name('workspace.team.')->controller(TeamController::class)->group(function (): void {
    Route::get('/', 'index')->name('index');
    Route::post('invitations', 'invite')->middleware('throttle:20,1')->name('invitations.store');
    Route::post('invitations/{invitation}/resend', 'resendInvitation')->name('invitations.resend');
    Route::delete('invitations/{invitation}', 'revokeInvitation')->name('invitations.destroy');
    Route::patch('members/{teamMember}', 'updateRole')->whereUuid('teamMember')->name('members.update');
    Route::delete('members/{teamMember}', 'remove')->whereUuid('teamMember')->name('members.destroy');
    Route::post('leave', 'leave')->name('leave');
    Route::post('transfer-ownership', 'transferOwnership')->name('transfer');
});

Route::post('onboarding/complete', [OnboardingController::class, 'complete'])->name('workspace.onboarding.complete');
