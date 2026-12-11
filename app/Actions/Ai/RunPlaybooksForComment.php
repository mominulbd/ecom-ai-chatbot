<?php

declare(strict_types=1);

namespace App\Actions\Ai;

use App\Actions\Inbox\Realtime;
use App\Enums\PlaybookKey;
use App\Enums\ReplyActor;
use App\Events\Inbox\CommentUpdated;
use App\Models\AiSetting;
use App\Models\Comment;
use App\Models\Playbook;
use App\Models\PlaybookRun;
use App\Services\Ai\Engine\PlaybookConfig;
use App\Services\Ai\Engine\Templates;
use Illuminate\Database\UniqueConstraintViolationException;
use Throwable;

/**
 * The comment → public reply + private DM playbook for a new FB/IG comment. CHANNELS calls this from
 * App\Actions\Channels\RecordInboundComment after storing a new comment. Sends through CHANNELS
 * App\Jobs\Channels\ReplyToComment (public + private) and HideComment. One run per comment (playbook_runs).
 *
 * Returns the run status: done | skipped:<reason> | failed.
 */
final class RunPlaybooksForComment
{
    public function __construct(private readonly SuggestCommentReply $suggest) {}

    public function handle(Comment $comment): string
    {
        $pb = Playbook::query()->where('key', PlaybookKey::CommentReplyDm->value)->first();
        if ($pb === null || ! $pb->enabled) {
            return 'skipped:disabled';
        }
        if ($comment->is_own) {
            return 'skipped:own_comment';
        }

        $cfg = PlaybookConfig::normalize(PlaybookKey::CommentReplyDm, $pb->config);
        // Meta comments only. TikTok comments never run this playbook: comment-to-DM is not allowed on TikTok in
        // Bangladesh (and the Graph reply jobs cannot reach TikTok anyway).
        $channel = match ($comment->channel_type->value) {
            'instagram' => 'instagram',
            'fb_comments', 'messenger' => 'fb_comments',
            default => null,
        };
        if ($channel === null || ! in_array($channel, $cfg['channels'], true)) {
            return 'skipped:channel';
        }
        if (! PlaybookConfig::inPostScope((string) $comment->post_external_id, $cfg['post_scope'])) {
            return 'skipped:post_scope';
        }
        if ($cfg['trigger'] === 'keywords' && ! PlaybookConfig::matchesKeywords((string) $comment->text, $cfg['keywords'])) {
            return 'skipped:no_keyword';
        }

        if (PlaybookRun::query()->where('dedupe_key', 'comment:'.$comment->id)->exists()) {
            return 'skipped:duplicate';
        }

        try {
            $run = PlaybookRun::query()->create([
                'playbook_key' => PlaybookKey::CommentReplyDm,
                'dedupe_key' => 'comment:'.$comment->id,
                'status' => 'pending',
                'comment_id' => $comment->id,
            ]);
        } catch (UniqueConstraintViolationException) {
            return 'skipped:duplicate';
        }

        try {
            $settings = AiSetting::query()->first();
            $aiAllowed = $settings !== null && $settings->enabled && $settings->comments_enabled;
            $suggestion = null;
            if ($aiAllowed && ($cfg['ai_public_reply'] || $cfg['ai_private_reply'])) {
                try {
                    $suggestion = $this->suggest->suggest($comment);
                } catch (Throwable $e) {
                    report($e); // fall back to the configured texts
                }
            }

            $name = $comment->author_name;
            $business = $settings?->business_name;
            $public = $cfg['ai_public_reply'] && filled($suggestion['public_reply'] ?? null) ? $suggestion['public_reply'] : PlaybookConfig::pick($cfg['public_replies']);
            $private = $cfg['ai_private_reply'] && filled($suggestion['private_reply'] ?? null) ? $suggestion['private_reply'] : $cfg['private_message'];

            $sent = [];
            if (filled($public) && $comment->public_replied_at === null) {
                $sent['public'] = self::dispatchReply($comment, Templates::render((string) $public, $name, $business), false);
            }
            if (filled($private) && $comment->private_replied_at === null) {
                $sent['private'] = self::dispatchReply($comment, Templates::render((string) $private, $name, $business), true);
            }
            if ($cfg['hide_comment'] && ! $comment->is_hidden) {
                $job = 'App\\Jobs\\Channels\\HideComment';
                $comment->forceFill(['is_hidden' => true])->save();
                if (class_exists($job)) {
                    dispatch(new $job((string) $comment->id, true));
                }
            }

            $failed = in_array(false, $sent, true);
            $run->forceFill([
                'status' => $failed ? 'failed' : 'done',
                'error' => $failed ? 'send_pipeline_unavailable' : null,
                'finished_at' => now(),
            ])->save();

            return $failed ? 'failed' : 'done';
        } catch (Throwable $e) {
            $run->forceFill(['status' => 'failed', 'error' => mb_substr($e->getMessage(), 0, 500), 'finished_at' => now()])->save();
            report($e);

            return 'failed';
        }
    }

    /** Stores the intended reply on the comment (as CHANNELS expects) and queues the Graph call, by 'ai'. */
    private static function dispatchReply(Comment $comment, string $text, bool $private): bool
    {
        $job = 'App\\Jobs\\Channels\\ReplyToComment';
        if (! class_exists($job)) {
            return false;
        }
        $comment->forceFill($private
            ? ['private_reply_text' => $text, 'private_reply_by' => ReplyActor::Ai, 'private_replied_at' => now(), 'error' => null]
            : ['public_reply_text' => $text, 'public_reply_by' => ReplyActor::Ai, 'public_replied_at' => now(), 'public_reply_external_id' => null, 'error' => null])->save();
        Realtime::dispatch(new CommentUpdated($comment));
        dispatch(new $job((string) $comment->id, $text, $private, 'ai'));

        return true;
    }
}
