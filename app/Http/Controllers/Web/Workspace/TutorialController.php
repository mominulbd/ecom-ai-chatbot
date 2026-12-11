<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Workspace;

use App\Actions\Workspace\Tutorials\ListTutorials;
use App\Actions\Workspace\Tutorials\RecordTutorialProgress;
use App\Enums\TutorialStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Workspace\Tutorials\RecordTutorialProgressRequest;
use App\Http\Resources\Workspace\TutorialResource;
use App\Models\Tutorial;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Video tutorials (Figma 16): library and player.
 */
class TutorialController extends Controller
{
    public function index(Request $request, ListTutorials $list): Response
    {
        $category = $request->query('category');
        $category = is_string($category) && in_array($category, ListTutorials::CATEGORIES, true) ? $category : null;
        $search = is_string($request->query('q')) ? mb_substr(trim($request->query('q')), 0, 100) : null;

        $all = $list->query($request->user())->get();

        return Inertia::render('workspace/tutorials/index', [
            'tutorials' => TutorialResource::collection($list->query($request->user(), $category, $search)->get())->resolve(),
            'all' => TutorialResource::collection($all)->resolve(),
            'categories' => collect(ListTutorials::CATEGORIES)
                ->map(fn (string $c): array => ['key' => $c, 'count' => $all->where('category', $c)->count()])
                ->filter(fn (array $c): bool => $c['count'] > 0)->values(),
            'filters' => ['category' => $category, 'q' => $search],
            'support_url' => null,
        ]);
    }

    public function show(Request $request, ListTutorials $list, string $tutorial): Response
    {
        $model = $list->query($request->user())->where('tutorials.slug', $tutorial)->first() ?? abort(404);

        $next = $list->query($request->user())
            ->where('tutorials.id', '!=', $model->id)
            ->reorder()
            ->orderByRaw('case when tp.completed_at is null then 0 else 1 end')
            ->orderByRaw('case when tutorials.category = ? then 0 else 1 end', [$model->category])
            ->orderBy('tutorials.position')
            ->limit(3)->get();

        return Inertia::render('workspace/tutorials/show', [
            'tutorial' => TutorialResource::make($model)->resolve(),
            'next' => TutorialResource::collection($next)->resolve(),
        ]);
    }

    public function progress(RecordTutorialProgressRequest $request, RecordTutorialProgress $record, Tutorial $tutorial): RedirectResponse|JsonResponse
    {
        abort_unless($tutorial->status === TutorialStatus::Published, 404);

        $progress = $record->handle($request->user(), $tutorial, (int) $request->validated('position_sec'), $request->validated('completed'));

        return $request->expectsJson() && ! $request->header('X-Inertia')
            ? response()->json(['data' => $progress])
            : back();
    }
}
