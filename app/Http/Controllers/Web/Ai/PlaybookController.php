<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Ai;

use App\Actions\Ai\EnsurePlaybooks;
use App\Actions\Ai\UpdatePlaybook;
use App\Http\Controllers\Controller;
use App\Http\Requests\Ai\UpdatePlaybookRequest;
use App\Http\Resources\Ai\PlaybookResource;
use App\Http\Resources\Ai\PlaybookRunResource;
use App\Models\Playbook;
use App\Models\PlaybookRun;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

/** Playbooks (L1): welcome message and comment → public reply + DM, with run logs. */
class PlaybookController extends Controller
{
    public function index(Request $r, EnsurePlaybooks $ensure): Response
    {
        $playbooks = $ensure->handle();
        $runs = PlaybookRun::query()->with(['conversation.contact', 'comment'])
            ->when(in_array($r->query('key'), ['welcome', 'comment_reply_dm'], true), fn ($q) => $q->where('playbook_key', $r->query('key')))
            ->latest('created_at')->limit(50)->get();

        return Inertia::render('ai/playbooks', [
            'playbooks' => PlaybookResource::collection($playbooks)->resolve(),
            'runs' => PlaybookRunResource::collection($runs)->resolve(),
            'filters' => ['key' => $r->query('key')],
            'canManage' => Gate::allows('manage-workspace'),
        ]);
    }

    public function update(UpdatePlaybookRequest $r, Playbook $playbook, UpdatePlaybook $update): RedirectResponse
    {
        $update->handle($playbook, $r->user(), $r->validated());

        return back()->with('toast', __('ai.toast.playbook_saved'));
    }
}
