<?php

declare(strict_types=1);

use App\Http\Controllers\Api\V1\Inbox\AssigneeController;
use App\Http\Controllers\Api\V1\Inbox\CommentController;
use App\Http\Controllers\Api\V1\Inbox\ContactController;
use App\Http\Controllers\Api\V1\Inbox\ConversationController;
use App\Http\Controllers\Api\V1\Inbox\MessageController;
use App\Http\Controllers\Api\V1\Inbox\NoteController;
use App\Http\Controllers\Api\V1\Inbox\TagController;
use Illuminate\Support\Facades\Route;

/*
| Inbox domain (mobile API). Prefix /api/v1, [auth:sanctum, workspace]. Names: api.v1.inbox.*
*/

Route::name('inbox.')->group(function (): void {
    Route::get('conversations', [ConversationController::class, 'index'])->name('conversations.index');
    Route::get('conversations/counts', [ConversationController::class, 'counts'])->name('conversations.counts');
    Route::get('conversations/{conversation}', [ConversationController::class, 'show'])->name('conversations.show');
    Route::post('conversations/{conversation}/read', [ConversationController::class, 'read'])->name('conversations.read');
    Route::post('conversations/{conversation}/takeover', [ConversationController::class, 'takeover'])->name('conversations.takeover');
    Route::post('conversations/{conversation}/give-back', [ConversationController::class, 'giveBack'])->name('conversations.give-back');
    Route::post('conversations/{conversation}/assign', [ConversationController::class, 'assign'])->name('conversations.assign');
    Route::patch('conversations/{conversation}/status', [ConversationController::class, 'status'])->name('conversations.status');
    Route::put('conversations/{conversation}/tags', [ConversationController::class, 'tags'])->name('conversations.tags');
    Route::post('conversations/{conversation}/suggest-reply', [ConversationController::class, 'suggest'])->name('conversations.suggest');

    Route::get('conversations/{conversation}/messages', [MessageController::class, 'index'])->name('messages.index');
    Route::post('conversations/{conversation}/messages', [MessageController::class, 'store'])->name('messages.store');
    Route::post('conversations/{conversation}/messages/{message}/retry', [MessageController::class, 'retry'])->name('messages.retry');

    Route::get('conversations/{conversation}/notes', [NoteController::class, 'index'])->name('notes.index');
    Route::post('conversations/{conversation}/notes', [NoteController::class, 'store'])->name('notes.store');
    Route::patch('conversations/{conversation}/notes/{note}', [NoteController::class, 'update'])->name('notes.update');
    Route::delete('conversations/{conversation}/notes/{note}', [NoteController::class, 'destroy'])->name('notes.destroy');

    Route::get('inbox/assignees', AssigneeController::class)->name('assignees.index');

    Route::get('tags', [TagController::class, 'index'])->name('tags.index');
    Route::post('tags', [TagController::class, 'store'])->name('tags.store');
    Route::patch('tags/{tag}', [TagController::class, 'update'])->name('tags.update');
    Route::delete('tags/{tag}', [TagController::class, 'destroy'])->name('tags.destroy');

    Route::get('contacts', [ContactController::class, 'index'])->name('contacts.index');
    Route::get('contacts/export', [ContactController::class, 'export'])->name('contacts.export');
    Route::get('contacts/{contact}', [ContactController::class, 'show'])->name('contacts.show');
    Route::patch('contacts/{contact}', [ContactController::class, 'update'])->name('contacts.update');
    Route::put('contacts/{contact}/tags', [ContactController::class, 'tags'])->name('contacts.tags');

    Route::get('comments', [CommentController::class, 'index'])->name('comments.index');
    Route::get('comments/posts', [CommentController::class, 'posts'])->name('comments.posts');
    Route::get('comments/stats', [CommentController::class, 'stats'])->name('comments.stats');
    Route::get('comments/{comment}', [CommentController::class, 'show'])->name('comments.show');
    Route::post('comments/{comment}/reply', [CommentController::class, 'reply'])->name('comments.reply');
    Route::post('comments/{comment}/hide', [CommentController::class, 'hide'])->name('comments.hide');
    Route::post('comments/{comment}/suggest', [CommentController::class, 'suggest'])->name('comments.suggest');
});
