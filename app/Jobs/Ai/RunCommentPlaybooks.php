<?php

declare(strict_types=1);

namespace App\Jobs\Ai;

use App\Actions\Ai\RunPlaybooksForComment;
use App\Jobs\Concerns\InteractsWithWorkspace;
use App\Models\Comment;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;

/**
 * Runs the comment → public reply + private DM playbook for a new inbound comment (queue 'ai'). Dispatched by
 * CHANNELS' RecordInboundComment after a new customer comment is stored.
 */
final class RunCommentPlaybooks implements ShouldQueue
{
    use InteractsWithWorkspace, Queueable;

    public int $tries = 2;

    /** @var list<int> */
    public array $backoff = [15];

    public function __construct(public string $commentId, ?string $workspaceId = null)
    {
        $this->workspaceId = $workspaceId ?? CurrentWorkspace::id() ?? (string) DB::table('comments')->where('id', $commentId)->value('workspace_id');
        $this->onQueue('ai');
    }

    public function handle(RunPlaybooksForComment $playbooks): string
    {
        $comment = Comment::query()->find($this->commentId);

        return $comment === null ? 'skipped:missing' : $playbooks->handle($comment);
    }
}
