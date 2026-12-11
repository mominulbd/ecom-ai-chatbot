<?php

declare(strict_types=1);

use App\Http\Controllers\Api\V1\Ai\KnowledgeDocumentController;
use App\Http\Controllers\Api\V1\Ai\KnowledgeItemController;
use App\Http\Controllers\Api\V1\Ai\PlaybookController;
use App\Http\Controllers\Api\V1\Ai\SettingsController;
use App\Http\Controllers\Api\V1\Ai\TestLabController;
use Illuminate\Support\Facades\Route;

/*
| Ai API routes. Owned by the ai feature agent.
| Auto-loaded by routes/api.php: prefix /api/v1, names "api.v1.", middleware [auth:sanctum, workspace].
| Name routes "ai.*" (full name api.v1.ai.*) and use controllers in App\Http\Controllers\Api\V1\Ai.
*/

Route::prefix('ai')->name('ai.')->group(function (): void {
    Route::get('settings', [SettingsController::class, 'show'])->name('settings.show');
    Route::patch('settings', [SettingsController::class, 'update'])->name('settings.update');
    Route::get('providers', [SettingsController::class, 'providers'])->name('providers');
    Route::get('usage', [SettingsController::class, 'usage'])->name('usage');

    Route::get('knowledge/items', [KnowledgeItemController::class, 'index'])->name('knowledge.items.index');
    Route::post('knowledge/items', [KnowledgeItemController::class, 'store'])->name('knowledge.items.store');
    Route::get('knowledge/items/{item}', [KnowledgeItemController::class, 'show'])->name('knowledge.items.show');
    Route::patch('knowledge/items/{item}', [KnowledgeItemController::class, 'update'])->name('knowledge.items.update');
    Route::delete('knowledge/items/{item}', [KnowledgeItemController::class, 'destroy'])->name('knowledge.items.destroy');
    Route::post('knowledge/reembed', [KnowledgeItemController::class, 'reembed'])->name('knowledge.reembed');
    Route::get('knowledge/search', [KnowledgeItemController::class, 'search'])->name('knowledge.search');

    Route::get('knowledge/documents', [KnowledgeDocumentController::class, 'index'])->name('knowledge.documents.index');
    Route::post('knowledge/documents', [KnowledgeDocumentController::class, 'store'])->name('knowledge.documents.store');
    Route::get('knowledge/documents/{document}', [KnowledgeDocumentController::class, 'show'])->name('knowledge.documents.show');
    Route::delete('knowledge/documents/{document}', [KnowledgeDocumentController::class, 'destroy'])->name('knowledge.documents.destroy');
    Route::post('knowledge/documents/{document}/reembed', [KnowledgeDocumentController::class, 'reembed'])->name('knowledge.documents.reembed');

    Route::post('test-lab/sessions', [TestLabController::class, 'store'])->name('test-lab.sessions.store');
    Route::get('test-lab/sessions/{session}', [TestLabController::class, 'show'])->name('test-lab.sessions.show');
    Route::patch('test-lab/sessions/{session}', [TestLabController::class, 'update'])->name('test-lab.sessions.update');
    Route::post('test-lab/sessions/{session}/reset', [TestLabController::class, 'reset'])->name('test-lab.sessions.reset');
    Route::post('test-lab/sessions/{session}/messages', [TestLabController::class, 'message'])->middleware('throttle:30,1')->name('test-lab.sessions.messages');

    Route::get('playbooks', [PlaybookController::class, 'index'])->name('playbooks.index');
    Route::get('playbooks/runs', [PlaybookController::class, 'runs'])->name('playbooks.runs');
    Route::get('playbooks/{playbook}', [PlaybookController::class, 'show'])->name('playbooks.show');
    Route::patch('playbooks/{playbook}', [PlaybookController::class, 'update'])->name('playbooks.update');
});
