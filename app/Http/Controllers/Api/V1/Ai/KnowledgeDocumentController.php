<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Ai;

use App\Actions\Ai\DeleteKnowledgeDocument;
use App\Actions\Ai\ReembedKnowledge;
use App\Actions\Ai\UploadKnowledgeDocument;
use App\Http\Controllers\Controller;
use App\Http\Requests\Ai\UploadKnowledgeDocumentRequest;
use App\Http\Resources\Ai\KnowledgeDocumentResource;
use App\Models\KnowledgeDocument;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;

/**
 * Knowledge base documents (PDF / text uploads → extraction → chunks → embeddings).
 *
 * @tags Ai
 */
class KnowledgeDocumentController extends Controller
{
    /** List documents (cursor-paginated, newest first). Poll `status` until ready | failed. */
    public function index(Request $r): AnonymousResourceCollection
    {
        $r->validate(['per_page' => ['sometimes', 'integer', 'min:1', 'max:100']]);

        return KnowledgeDocumentResource::collection(KnowledgeDocument::query()->orderByDesc('created_at')->orderByDesc('id')
            ->cursorPaginate(min((int) $r->query('per_page', 30), 100)));
    }

    /**
     * Upload a document.
     *
     * multipart/form-data `file` (pdf, txt, md, csv) and optional `title`. Returns 402 PLAN_LIMIT_REACHED when the
     * plan's knowledge file limit is used up. Processing runs in the background.
     */
    public function store(UploadKnowledgeDocumentRequest $r, UploadKnowledgeDocument $upload): JsonResponse
    {
        return KnowledgeDocumentResource::make($upload->handle($r->user(), $r->file('file'), $r->validated('title')))->response()->setStatusCode(201);
    }

    /** Get a document. */
    public function show(KnowledgeDocument $document): KnowledgeDocumentResource
    {
        return KnowledgeDocumentResource::make($document);
    }

    /** Delete a document (and its chunks and file). */
    public function destroy(KnowledgeDocument $document, DeleteKnowledgeDocument $delete): Response
    {
        Gate::authorize('manage-workspace');
        $delete->handle($document);

        return response()->noContent();
    }

    /** Re-process a document (extract, chunk, embed again). */
    public function reembed(KnowledgeDocument $document, ReembedKnowledge $reembed): KnowledgeDocumentResource
    {
        Gate::authorize('manage-workspace');
        $reembed->handle(doc: $document);

        return KnowledgeDocumentResource::make($document->refresh());
    }
}
