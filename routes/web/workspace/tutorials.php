<?php

declare(strict_types=1);

use App\Http\Controllers\Web\Workspace\TutorialController;
use Illuminate\Support\Facades\Route;

// Video tutorials (Figma 16).
Route::get('tutorials', [TutorialController::class, 'index'])->name('workspace.tutorials.index');
Route::get('tutorials/{tutorial}', [TutorialController::class, 'show'])->name('workspace.tutorials.show');
Route::post('tutorials/{tutorial}/progress', [TutorialController::class, 'progress'])->name('workspace.tutorials.progress');
