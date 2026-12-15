<?php

declare(strict_types=1);

use App\Http\Controllers\Web\Workspace\Admin\EvalController;
use Illuminate\Support\Facades\Route;

/*
| Admin console · Eval sets & model runs (plan §6.3 #15). Auto-loaded inside prefix /admin, names "admin.".
| Loaded before workspace.php (alphabetical), so these win over the "coming soon" {module} catch-all.
| GET = view level, POST = edit level (admin.permission maps admin.evals.* to the `evals` module).
*/

Route::get('evals', [EvalController::class, 'index'])->name('evals.index');
Route::post('evals', [EvalController::class, 'store'])->name('evals.store');
Route::post('evals/runs', [EvalController::class, 'startRuns'])->name('evals.runs.store');
Route::get('evals/runs/{run}', [EvalController::class, 'run'])->whereUuid('run')->name('evals.runs.show');
Route::post('evals/runs/{run}/baseline', [EvalController::class, 'baseline'])->whereUuid('run')->name('evals.runs.baseline');
Route::get('evals/{set}', [EvalController::class, 'show'])->whereUuid('set')->name('evals.show');
Route::get('evals/{set}/export', [EvalController::class, 'export'])->whereUuid('set')->name('evals.export');
Route::post('evals/{set}/import', [EvalController::class, 'import'])->whereUuid('set')->name('evals.import');
