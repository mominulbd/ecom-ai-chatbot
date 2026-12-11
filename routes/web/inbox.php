<?php

declare(strict_types=1);

use App\Http\Controllers\Web\Inbox\CommentController;
use App\Http\Controllers\Web\Inbox\ConversationActionController;
use App\Http\Controllers\Web\Inbox\CustomerController;
use App\Http\Controllers\Web\Inbox\InboxController;
use App\Http\Controllers\Web\Inbox\MessageController;
use App\Http\Controllers\Web\Inbox\NoteController;
use App\Http\Controllers\Web\Inbox\TagController;
use Illuminate\Support\Facades\Route;

/*
| Inbox domain (web). Loaded inside [auth, verified, workspace]. Names: inbox.*
*/

Route::name('inbox.')->group(function (): void {
    Route::get('inbox', [InboxController::class, 'index'])->name('index');
    Route::get('inbox/{conversation}', [InboxController::class, 'index'])->name('show');

    Route::prefix('inbox/{conversation}')->name('conversations.')->controller(ConversationActionController::class)->group(function (): void {
        Route::get('messages', 'messages')->name('messages');
        Route::post('takeover', 'takeover')->name('takeover');
        Route::post('give-back', 'giveBack')->name('give-back');
        Route::post('assign', 'assign')->name('assign');
        Route::patch('status', 'status')->name('status');
        Route::put('tags', 'tags')->name('tags');
        Route::post('read', 'read')->name('read');
        Route::post('suggest', 'suggest')->name('suggest');
    });

    Route::post('inbox/{conversation}/messages', [MessageController::class, 'store'])->name('messages.store');
    Route::post('inbox/{conversation}/messages/{message}/retry', [MessageController::class, 'retry'])->name('messages.retry');

    Route::post('inbox/{conversation}/notes', [NoteController::class, 'store'])->name('notes.store');
    Route::patch('inbox/{conversation}/notes/{note}', [NoteController::class, 'update'])->name('notes.update');
    Route::delete('inbox/{conversation}/notes/{note}', [NoteController::class, 'destroy'])->name('notes.destroy');

    Route::post('tags', [TagController::class, 'store'])->name('tags.store');
    Route::patch('tags/{tag}', [TagController::class, 'update'])->name('tags.update');
    Route::delete('tags/{tag}', [TagController::class, 'destroy'])->name('tags.destroy');

    Route::get('comments', [CommentController::class, 'index'])->name('comments.index');
    Route::post('comments/{comment}/reply', [CommentController::class, 'reply'])->name('comments.reply');
    Route::post('comments/{comment}/hide', [CommentController::class, 'hide'])->name('comments.hide');
    Route::post('comments/{comment}/suggest', [CommentController::class, 'suggest'])->name('comments.suggest');

    Route::get('customers', [CustomerController::class, 'index'])->name('customers.index');
    Route::get('customers/export', [CustomerController::class, 'export'])->name('customers.export');
    Route::get('customers/{contact}', [CustomerController::class, 'show'])->name('customers.show');
    Route::patch('customers/{contact}', [CustomerController::class, 'update'])->name('customers.update');
    Route::put('customers/{contact}/tags', [CustomerController::class, 'tags'])->name('customers.tags');
});
