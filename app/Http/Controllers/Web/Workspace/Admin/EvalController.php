<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Workspace\Admin;

use App\Actions\Workspace\Admin\CreateEvalSet;
use App\Actions\Workspace\Admin\ImportEvalCases;
use App\Actions\Workspace\Admin\SetEvalBaseline;
use App\Actions\Workspace\Admin\StartEvalRuns;
use App\Enums\ActorType;
use App\Http\Requests\Workspace\Admin\Evals\ImportEvalCasesRequest;
use App\Http\Requests\Workspace\Admin\Evals\SetEvalBaselineRequest;
use App\Http\Requests\Workspace\Admin\Evals\StartEvalRunsRequest;
use App\Http\Requests\Workspace\Admin\Evals\StoreEvalSetRequest;
use App\Http\Resources\Workspace\Admin\Evals\EvalCaseResource;
use App\Http\Resources\Workspace\Admin\Evals\EvalResultResource;
use App\Http\Resources\Workspace\Admin\Evals\EvalRunResource;
use App\Models\EvalCase;
use App\Models\EvalResult;
use App\Models\EvalRun;
use App\Models\EvalSet;
use App\Models\User;
use App\Services\Evals\EvalBoard;
use App\Services\Evals\EvalPrompt;
use App\Services\Workspace\AdminStats;
use App\Support\Audit;
use App\Support\Platform\PlatformSetting;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Inertia\Response;

/**
 * Eval sets & model runs (Figma 36:67967; plan §6.3 #15, decision D10). Golden Bangla/Banglish conversations
 * gate prompt and model changes: a release is blocked when a set drops more than 2 pts vs its baseline.
 * Viewing needs `evals` view; creating sets, importing and running need edit (admin.permission middleware).
 */
class EvalController extends AdminController
{
    public function __construct(private readonly EvalBoard $board) {}

    public function index(): Response
    {
        return AdminStats::platform(fn (): Response => $this->render('admin/evals/index', [
            'sets' => $this->board->sets(),
            'recent_runs' => EvalRunResource::collection(
                EvalRun::query()->with('set:id,name')->latest()->limit(6)->get(),
            )->resolve(),
            'providers' => $this->board->providers(),
            'prompt_version' => EvalPrompt::version(),
            'max_drop_pts' => EvalBoard::MAX_DROP_PTS,
            'fx_bdt_per_usd' => $this->fx(),
        ]));
    }

    public function show(Request $request, EvalSet $set): Response
    {
        return AdminStats::platform(function () use ($request, $set): Response {
            $runs = EvalRun::query()->where('eval_set_id', $set->id)->with('creator:id,name')->latest()
                ->paginate(15)->withQueryString();

            return $this->render('admin/evals/show', [
                'set' => $this->board->setRow($set->loadCount('cases'), EvalRun::query()->where('eval_set_id', $set->id)->latest()->get()),
                'cases' => EvalCaseResource::collection($set->cases()->get())->resolve(),
                'comparison' => EvalRunResource::collection($this->board->comparison($set))->resolve(),
                'runs' => EvalRunResource::collection($runs),
                'tab' => in_array($request->query('tab'), ['runs', 'cases'], true) ? $request->query('tab') : 'runs',
                'providers' => $this->board->providers(),
                'prompt_version' => EvalPrompt::version(),
                'max_drop_pts' => EvalBoard::MAX_DROP_PTS,
                'fx_bdt_per_usd' => $this->fx(),
            ]);
        });
    }

    public function run(Request $request, EvalRun $run): Response
    {
        return AdminStats::platform(function () use ($request, $run): Response {
            $run->load(['set', 'creator:id,name']);
            $filter = in_array($request->query('result'), ['failed', 'passed'], true) ? $request->query('result') : 'all';
            $baseline = EvalRun::query()->where('eval_set_id', $run->eval_set_id)->where('is_baseline', true)->whereKeyNot($run->id)->first();

            $results = EvalResult::query()->where('eval_run_id', $run->id)->with('case')
                ->when($filter !== 'all', fn ($q) => $q->where('passed', $filter === 'passed'))
                ->get()
                ->sortBy(fn (EvalResult $r): int => $r->case->position ?? 0)
                ->values();

            return $this->render('admin/evals/run', [
                'run' => EvalRunResource::make($run)->resolve(),
                'set' => ['id' => $run->set->id, 'name' => $run->set->name],
                'results' => EvalResultResource::collection($results)->resolve(),
                'filter' => $filter,
                'pending_cases' => max(0, $run->total_cases - $run->completed_cases),
                'baseline' => $baseline ? EvalRunResource::make($baseline)->resolve() : null,
                'baseline_passed' => $baseline
                    ? (object) EvalResult::query()->where('eval_run_id', $baseline->id)->pluck('passed', 'eval_case_id')->all()
                    : (object) [],
                'fx_bdt_per_usd' => $this->fx(),
            ]);
        });
    }

    public function store(StoreEvalSetRequest $request, CreateEvalSet $create): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        $set = AdminStats::platform(fn (): EvalSet => $create->handle($user, $request->setData()));

        return to_route('admin.evals.show', $set)->with('toast', "Eval set \"{$set->name}\" created.");
    }

    public function import(ImportEvalCasesRequest $request, EvalSet $set, ImportEvalCases $import): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        /** @var list<array<string, mixed>> $cases */
        $cases = array_values((array) $request->validated('cases'));
        $count = AdminStats::platform(fn (): int => $import->handle($set, $cases, $request->boolean('replace'), $user));

        return to_route('admin.evals.show', ['set' => $set, 'tab' => 'cases'])
            ->with('toast', "Imported {$count} case".($count === 1 ? '' : 's').'.');
    }

    public function export(EvalSet $set): JsonResponse
    {
        return AdminStats::platform(function () use ($set): JsonResponse {
            Audit::record('eval.cases_exported', $set, ['set' => $set->name], actor: ActorType::PlatformAdmin);

            return response()->json([
                'name' => $set->name,
                'description' => $set->description,
                'version' => 1,
                'exported_at' => now()->toIso8601String(),
                'cases' => $set->cases()->get()->map(fn (EvalCase $c): array => $c->toExport())->all(),
            ], 200, [
                'Content-Disposition' => 'attachment; filename="eval-'.Str::slug($set->slug).'.json"',
            ], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        });
    }

    public function startRuns(StartEvalRunsRequest $request, StartEvalRuns $start): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        /** @var list<array{provider: string, model?: string|null}> $targets */
        $targets = array_values((array) $request->validated('targets'));

        $runs = AdminStats::platform(fn (): array => $start->handle(
            $user,
            EvalSet::query()->whereIn('id', (array) $request->validated('set_ids'))->get(),
            $targets,
            $request->boolean('judge', true),
            $request->validated('reason'),
        ));

        $count = count($runs);
        $sets = collect($runs)->pluck('eval_set_id')->unique();

        return ($sets->count() === 1 ? to_route('admin.evals.show', $sets->first()) : back())
            ->with('toast', ['type' => 'info', 'message' => "Started {$count} eval run".($count === 1 ? '' : 's').'. Results update live.']);
    }

    public function baseline(SetEvalBaselineRequest $request, EvalRun $run, SetEvalBaseline $action): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        AdminStats::platform(fn (): EvalRun => $action->handle($run, $user, $request->validated('reason')));

        return back()->with('toast', "{$run->reference()} is now the production baseline.");
    }

    private function fx(): float
    {
        return (float) PlatformSetting::get('fx.bdt_per_usd', 120.0);
    }
}
