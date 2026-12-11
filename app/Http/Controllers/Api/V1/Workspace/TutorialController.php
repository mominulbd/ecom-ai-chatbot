<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Workspace;

use App\Actions\Workspace\Tutorials\ListTutorials;
use App\Actions\Workspace\Tutorials\RecordTutorialProgress;
use App\Enums\TutorialStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Workspace\Tutorials\RecordTutorialProgressRequest;
use App\Http\Resources\Workspace\TutorialResource;
use App\Models\Tutorial;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/**
 * Bangla video tutorials with the signed-in user's watch progress.
 *
 * @tags Tutorials
 */
class TutorialController extends Controller
{
    /**
     * List tutorials.
     *
     * Published tutorials ordered by position, cursor-paginated (`per_page` default 30, max 100).
     * Filters: `category` (getting_started, channels, ai_assistant, products, orders_delivery, team_inbox,
     * automations, billing, troubleshooting) and `q` (search in the Bangla/English title and description).
     */
    public function index(Request $request, ListTutorials $list): AnonymousResourceCollection
    {
        $category = $request->query('category');
        $search = $request->query('q');

        return TutorialResource::collection(
            $list->query(
                $request->user(),
                is_string($category) && in_array($category, ListTutorials::CATEGORIES, true) ? $category : null,
                is_string($search) ? mb_substr($search, 0, 100) : null,
            )->cursorPaginate(max(1, min((int) $request->query('per_page', 30), 100))),
        );
    }

    /**
     * Get a tutorial.
     *
     * By slug. `embed_url` is ready for an in-app web view.
     */
    public function show(Request $request, ListTutorials $list, string $tutorial): TutorialResource
    {
        return TutorialResource::make($list->query($request->user())->where('tutorials.slug', $tutorial)->first() ?? abort(404));
    }

    /**
     * Save watch progress.
     *
     * `position_sec` only moves forward; `completed: true` marks the video watched, `completed: false` resets it.
     * Watching 90% marks it complete automatically.
     */
    public function progress(RecordTutorialProgressRequest $request, RecordTutorialProgress $record, Tutorial $tutorial): JsonResponse
    {
        abort_unless($tutorial->status === TutorialStatus::Published, 404);

        return response()->json(['data' => $record->handle($request->user(), $tutorial, (int) $request->validated('position_sec'), $request->validated('completed'))]);
    }
}
