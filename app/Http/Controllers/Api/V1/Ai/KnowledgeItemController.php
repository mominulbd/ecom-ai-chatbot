<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Ai;

use App\Actions\Ai\DeleteKnowledgeItem;
use App\Actions\Ai\ReembedKnowledge;
use App\Actions\Ai\SaveKnowledgeItem;
use App\Actions\Ai\SearchKnowledgePreview;
use App\Http\Controllers\Controller;
use App\Http\Requests\Ai\KnowledgeItemRequest;
use App\Http\Requests\Ai\SearchKnowledgeRequest;
use App\Http\Resources\Ai\KnowledgeItemResource;
use App\Http\Resources\Ai\KnowledgeSearchResultResource;
use App\Models\KnowledgeItem;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;

/**
 * Knowledge base Q&A items.
 *
 * @tags Ai
 */
class KnowledgeItemController extends Controller
{
    /**
     * List Q&A items.
     *
     * Cursor-paginated (default 30, max 100), most recently updated first. `q` filters question/answer text.
     */
    public function index(Request $r): AnonymousResourceCollection
    {
        $r->validate(['q' => ['sometimes', 'nullable', 'string', 'max:200'], 'per_page' => ['sometimes', 'integer', 'min:1', 'max:100']]);
        $q = trim((string) $r->query('q', ''));
        $like = '%'.addcslashes($q, '\\%_').'%';

        return KnowledgeItemResource::collection(KnowledgeItem::query()
            ->when($q !== '', fn ($w) => $w->where(fn ($x) => $x->where('question', 'ilike', $like)->orWhere('answer', 'ilike', $like)))
            ->orderByDesc('updated_at')->orderByDesc('id')
            ->cursorPaginate(min((int) $r->query('per_page', 30), 100)));
    }

    /** Create a Q&A item (embedded in the background). */
    public function store(KnowledgeItemRequest $r, SaveKnowledgeItem $save): JsonResponse
    {
        return KnowledgeItemResource::make($save->handle(null, $r->user(), $r->validated()))->response()->setStatusCode(201);
    }

    /** Get a Q&A item. */
    public function show(KnowledgeItem $item): KnowledgeItemResource
    {
        return KnowledgeItemResource::make($item);
    }

    /** Update a Q&A item (partial; re-embedded when the text changes). */
    public function update(KnowledgeItemRequest $r, KnowledgeItem $item, SaveKnowledgeItem $save): KnowledgeItemResource
    {
        return KnowledgeItemResource::make($save->handle($item, $r->user(), $r->validated()));
    }

    /** Delete a Q&A item. */
    public function destroy(KnowledgeItem $item, DeleteKnowledgeItem $delete): Response
    {
        Gate::authorize('manage-workspace');
        $delete->handle($item);

        return response()->noContent();
    }

    /** Re-embed the whole knowledge base (items and documents). */
    public function reembed(ReembedKnowledge $reembed): JsonResponse
    {
        Gate::authorize('manage-workspace');

        return response()->json(['data' => ['queued' => $reembed->handle()]], 202);
    }

    /**
     * Knowledge search preview.
     *
     * What the AI would retrieve for a customer question (hybrid keyword + semantic search). `semantic` is false
     * when no embedding provider is available.
     */
    public function search(SearchKnowledgeRequest $r, SearchKnowledgePreview $search): JsonResponse
    {
        $out = $search->handle((string) $r->validated('query'), (int) ($r->validated('limit') ?? 5));

        return response()->json(['data' => KnowledgeSearchResultResource::collection($out['results'])->resolve(), 'meta' => ['semantic' => $out['semantic']]]);
    }
}
