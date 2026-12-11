<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\TikTok;

use App\Actions\TikTok\TikTokCommentActions;
use App\Http\Controllers\Controller;
use App\Http\Requests\TikTok\HideTikTokCommentRequest;
use App\Http\Requests\TikTok\ReplyTikTokCommentRequest;
use App\Http\Requests\TikTok\TikTokRequest;
use App\Models\Comment;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;

/**
 * Reply / hide / AI suggest on TikTok comments (TikTok management page).
 */
class TikTokCommentController extends Controller
{
    public function reply(ReplyTikTokCommentRequest $r, Comment $comment, TikTokCommentActions $actions): RedirectResponse
    {
        $actions->reply($comment, (string) $r->validated('text'));

        return back()->with('toast', __('tiktok.reply_queued'));
    }

    public function hide(HideTikTokCommentRequest $r, Comment $comment, TikTokCommentActions $actions): RedirectResponse
    {
        $hidden = $r->boolean('hidden');
        $actions->setHidden($comment, $hidden);

        return back()->with('toast', $hidden ? __('tiktok.comment_hidden') : __('tiktok.comment_unhidden'));
    }

    public function suggest(TikTokRequest $r, Comment $comment, TikTokCommentActions $actions): JsonResponse
    {
        return response()->json(['data' => ['text' => $actions->suggest($comment)]]);
    }
}
