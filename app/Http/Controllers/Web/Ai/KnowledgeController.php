<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Ai;

use App\Actions\Ai\DeleteKnowledgeDocument;
use App\Actions\Ai\DeleteKnowledgeItem;
use App\Actions\Ai\ReembedKnowledge;
use App\Actions\Ai\SaveKnowledgeItem;
use App\Actions\Ai\SearchKnowledgePreview;
use App\Actions\Ai\UploadKnowledgeDocument;
use App\Http\Controllers\Controller;
use App\Http\Requests\Ai\KnowledgeItemRequest;
use App\Http\Requests\Ai\SearchKnowledgeRequest;
use App\Http\Requests\Ai\UploadKnowledgeDocumentRequest;
use App\Http\Resources\Ai\KnowledgeDocumentResource;
use App\Http\Resources\Ai\KnowledgeItemResource;
use App\Models\KnowledgeChunk;
use App\Models\KnowledgeDocument;
use App\Models\KnowledgeItem;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

/** Knowledge base: Q&A items, uploaded documents, search preview, re-embed. */
class KnowledgeController extends Controller
{
    public function index(Request $r): Response
    {
        $q = trim((string) $r->query('q', ''));
        $items = KnowledgeItem::query()
            ->when($q !== '', fn ($w) => $w->where(fn ($x) => $x->where('question', 'ilike', '%'.addcslashes($q, '\\%_').'%')->orWhere('answer', 'ilike', '%'.addcslashes($q, '\\%_').'%')))
            ->latest('updated_at')->limit(500)->get();

        return Inertia::render('ai/knowledge', [
            'items' => KnowledgeItemResource::collection($items)->resolve(),
            'documents' => KnowledgeDocumentResource::collection(KnowledgeDocument::query()->latest()->limit(200)->get())->resolve(),
            'counts' => [
                'items' => KnowledgeItem::query()->count(),
                'documents' => KnowledgeDocument::query()->count(),
                'chunks' => KnowledgeChunk::query()->count(),
            ],
            'filters' => ['q' => $q],
            'tab' => $r->query('tab') === 'documents' ? 'documents' : 'faq',
            'maxUploadKb' => (int) config('ai-engine.knowledge.max_upload_kb', 20480),
            'canManage' => Gate::allows('manage-workspace'),
        ]);
    }

    public function storeItem(KnowledgeItemRequest $r, SaveKnowledgeItem $save): RedirectResponse
    {
        $save->handle(null, $r->user(), $r->validated());

        return back()->with('toast', __('ai.toast.item_saved'));
    }

    public function updateItem(KnowledgeItemRequest $r, KnowledgeItem $item, SaveKnowledgeItem $save): RedirectResponse
    {
        $save->handle($item, $r->user(), $r->validated());

        return back()->with('toast', __('ai.toast.item_saved'));
    }

    public function destroyItem(KnowledgeItem $item, DeleteKnowledgeItem $delete): RedirectResponse
    {
        Gate::authorize('manage-workspace');
        $delete->handle($item);

        return back()->with('toast', __('ai.toast.item_deleted'));
    }

    public function storeDocument(UploadKnowledgeDocumentRequest $r, UploadKnowledgeDocument $upload): RedirectResponse
    {
        $upload->handle($r->user(), $r->file('file'), $r->validated('title'));

        return back()->with('toast', __('ai.toast.document_uploaded'));
    }

    public function destroyDocument(KnowledgeDocument $document, DeleteKnowledgeDocument $delete): RedirectResponse
    {
        Gate::authorize('manage-workspace');
        $delete->handle($document);

        return back()->with('toast', __('ai.toast.document_deleted'));
    }

    public function reembedDocument(KnowledgeDocument $document, ReembedKnowledge $reembed): RedirectResponse
    {
        Gate::authorize('manage-workspace');
        $reembed->handle(doc: $document);

        return back()->with('toast', __('ai.toast.reembed_queued'));
    }

    public function reembedAll(ReembedKnowledge $reembed): RedirectResponse
    {
        Gate::authorize('manage-workspace');
        $reembed->handle();

        return back()->with('toast', __('ai.toast.reembed_queued'));
    }

    public function search(SearchKnowledgeRequest $r, SearchKnowledgePreview $search): JsonResponse
    {
        return response()->json(['data' => $search->handle((string) $r->validated('query'), (int) ($r->validated('limit') ?? 5))]);
    }
}
