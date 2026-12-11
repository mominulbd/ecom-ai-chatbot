<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Inbox;

use App\Actions\Inbox\ConversationContext;
use App\Http\Controllers\Controller;
use App\Http\Requests\Inbox\InboxRequest;

/**
 * @tags Inbox
 */
class AssigneeController extends Controller
{
    /**
     * List assignable members.
     *
     * Workspace members with role, availability and their number of open assigned conversations (`open_count`).
     *
     * @return array{data: list<array<string, mixed>>}
     */
    public function __invoke(InboxRequest $r, ConversationContext $ctx): array
    {
        return ['data' => $ctx->members($r)];
    }
}
