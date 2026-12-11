<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Ai;

use App\Actions\Ai\EnsurePlaybooks;
use App\Actions\Ai\UpdatePlaybook;
use App\Http\Controllers\Controller;
use App\Http\Requests\Ai\UpdatePlaybookRequest;
use App\Http\Resources\Ai\PlaybookResource;
use App\Http\Resources\Ai\PlaybookRunResource;
use App\Models\Playbook;
use App\Models\PlaybookRun;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;

/**
 * Playbooks (L1): `welcome` (first-message greeting) and `comment_reply_dm` (comment → public reply + private DM).
 * Both are off by default.
 *
 * @tags Ai
 */
class PlaybookController extends Controller
{
    /** List playbooks with config and 7-day run stats. */
    public function index(EnsurePlaybooks $ensure): AnonymousResourceCollection
    {
        return PlaybookResource::collection($ensure->handle());
    }

    /** Get a playbook. */
    public function show(Playbook $playbook): PlaybookResource
    {
        return PlaybookResource::make($playbook);
    }

    /** Turn a playbook on/off and/or update its config (owner/admin). */
    public function update(UpdatePlaybookRequest $r, Playbook $playbook, UpdatePlaybook $update): PlaybookResource
    {
        return PlaybookResource::make($update->handle($playbook, $r->user(), $r->validated()));
    }

    /** Playbook run log (cursor-paginated, newest first; filter by `key`). */
    public function runs(Request $r): AnonymousResourceCollection
    {
        $r->validate(['key' => ['sometimes', Rule::in(['welcome', 'comment_reply_dm'])], 'per_page' => ['sometimes', 'integer', 'min:1', 'max:100']]);

        return PlaybookRunResource::collection(PlaybookRun::query()->with(['conversation.contact', 'comment'])
            ->when($r->filled('key'), fn ($q) => $q->where('playbook_key', $r->query('key')))
            ->orderByDesc('created_at')->orderByDesc('id')
            ->cursorPaginate(min((int) $r->query('per_page', 30), 100)));
    }
}
