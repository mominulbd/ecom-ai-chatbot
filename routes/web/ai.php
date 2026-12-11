<?php

declare(strict_types=1);

use App\Http\Controllers\Web\Ai\AiSettingsController;
use App\Http\Controllers\Web\Ai\KnowledgeController;
use App\Http\Controllers\Web\Ai\PlaybookController;
use App\Http\Controllers\Web\Ai\TestLabController;
use Illuminate\Support\Facades\Route;

/*
| Ai web routes. Owned by the ai feature agent.
| Auto-loaded by routes/web.php inside middleware [auth, verified, workspace].
| Name routes "ai.*" and use controllers in App\Http\Controllers\Web\Ai.
*/

Route::prefix('ai')->name('ai.')->group(function (): void {
    Route::get('/', [AiSettingsController::class, 'index'])->name('index');
    Route::get('persona', [AiSettingsController::class, 'show'])->name('persona');
    Route::patch('settings', [AiSettingsController::class, 'update'])->name('settings.update');
    Route::patch('channels/{channel}', [AiSettingsController::class, 'channel'])->name('channels.update');
    Route::get('usage', [AiSettingsController::class, 'usage'])->name('usage');

    Route::get('knowledge', [KnowledgeController::class, 'index'])->name('knowledge');
    Route::post('knowledge/items', [KnowledgeController::class, 'storeItem'])->name('knowledge.items.store');
    Route::patch('knowledge/items/{item}', [KnowledgeController::class, 'updateItem'])->name('knowledge.items.update');
    Route::delete('knowledge/items/{item}', [KnowledgeController::class, 'destroyItem'])->name('knowledge.items.destroy');
    Route::post('knowledge/documents', [KnowledgeController::class, 'storeDocument'])->name('knowledge.documents.store');
    Route::delete('knowledge/documents/{document}', [KnowledgeController::class, 'destroyDocument'])->name('knowledge.documents.destroy');
    Route::post('knowledge/documents/{document}/reembed', [KnowledgeController::class, 'reembedDocument'])->name('knowledge.documents.reembed');
    Route::post('knowledge/reembed', [KnowledgeController::class, 'reembedAll'])->name('knowledge.reembed');
    Route::get('knowledge/search', [KnowledgeController::class, 'search'])->name('knowledge.search');

    Route::get('test-lab', [TestLabController::class, 'show'])->name('test-lab');
    Route::post('test-lab/sessions', [TestLabController::class, 'store'])->name('test-lab.sessions.store');
    Route::patch('test-lab/sessions/{session}', [TestLabController::class, 'update'])->name('test-lab.sessions.update');
    Route::post('test-lab/sessions/{session}/reset', [TestLabController::class, 'reset'])->name('test-lab.sessions.reset');
    Route::post('test-lab/sessions/{session}/messages', [TestLabController::class, 'message'])->middleware('throttle:30,1')->name('test-lab.sessions.messages');

    Route::get('playbooks', [PlaybookController::class, 'index'])->name('playbooks');
    Route::patch('playbooks/{playbook}', [PlaybookController::class, 'update'])->name('playbooks.update');
});
