<?php

declare(strict_types=1);

namespace App\Jobs\Ai;

use App\Enums\KnowledgeDocStatus;
use App\Enums\KnowledgeSourceType;
use App\Jobs\Concerns\InteractsWithWorkspace;
use App\Models\KnowledgeChunk;
use App\Models\KnowledgeDocument;
use App\Services\Ai\AiGateway;
use App\Services\Ai\AiUnavailable;
use App\Services\Ai\Engine\TextChunker;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use RuntimeException;
use Smalot\PdfParser\Parser;
use Throwable;

/**
 * Knowledge document pipeline (queue 'ai'): download from storage → text extraction (PDF via smalot/pdfparser,
 * plain text / Markdown / CSV as is) → chunking → embeddings in batches → status ready (or failed with the error).
 * Re-running it re-chunks and re-embeds the document.
 */
final class ProcessKnowledgeDocument implements ShouldQueue
{
    use InteractsWithWorkspace, Queueable;

    public int $tries = 2;

    /** @var list<int> */
    public array $backoff = [30];

    public int $timeout = 600;

    public function __construct(public string $documentId, ?string $workspaceId = null)
    {
        $this->workspaceId = $workspaceId ?? CurrentWorkspace::id() ?? (string) DB::table('knowledge_documents')->where('id', $documentId)->value('workspace_id');
        $this->onQueue('ai');
    }

    public function handle(AiGateway $ai): void
    {
        $doc = KnowledgeDocument::query()->with('mediaAsset')->find($this->documentId);
        if ($doc === null) {
            return;
        }

        $doc->forceFill(['status' => KnowledgeDocStatus::Processing, 'error' => null])->save();

        try {
            [$text, $pages] = $this->extract($doc);
            $chunks = array_slice(TextChunker::chunk($text), 0, (int) config('ai-engine.knowledge.max_chunks', 400));
            if ($chunks === []) {
                throw new RuntimeException(__('ai.knowledge.errors.no_text'));
            }

            $vectors = [];
            $model = null;
            try {
                foreach (array_chunk($chunks, max(1, (int) config('ai-engine.knowledge.embed_batch', 64))) as $batch) {
                    $e = $ai->embed($batch, purpose: 'embed');
                    array_push($vectors, ...$e->vectors);
                    $model = $e->model;
                }
            } catch (AiUnavailable $e) {
                report($e);
                $vectors = []; // keep the text; lexical search still works, re-embed later
            }

            DB::transaction(function () use ($doc, $chunks, $vectors, $model, $pages): void {
                KnowledgeChunk::query()->where('document_id', $doc->id)->delete();
                foreach ($chunks as $i => $content) {
                    KnowledgeChunk::query()->create([
                        'source_type' => KnowledgeSourceType::Document,
                        'document_id' => $doc->id,
                        'chunk_index' => $i,
                        'content' => $content,
                        'token_count' => TextChunker::estimateTokens($content),
                        'embedding' => $vectors[$i] ?? null,
                        'embedding_model' => isset($vectors[$i]) ? $model : null,
                        'metadata' => ['title' => $doc->title],
                    ]);
                }
                $doc->forceFill([
                    'status' => KnowledgeDocStatus::Ready,
                    'page_count' => $pages,
                    'chunk_count' => count($chunks),
                    'error' => $vectors === [] ? __('ai.knowledge.errors.not_embedded') : null,
                ])->save();
            });
        } catch (Throwable $e) {
            report($e);
            $doc->forceFill(['status' => KnowledgeDocStatus::Failed, 'error' => mb_substr($e->getMessage(), 0, 500)])->save();
        }
    }

    /**
     * @return array{0: string, 1: int|null} text and page count
     */
    private function extract(KnowledgeDocument $doc): array
    {
        $asset = $doc->mediaAsset;
        if ($asset === null) {
            throw new RuntimeException(__('ai.knowledge.errors.file_missing'));
        }
        $bytes = Storage::disk($asset->disk)->get($asset->storage_key);
        if ($bytes === null) {
            throw new RuntimeException(__('ai.knowledge.errors.file_missing'));
        }

        if ($doc->mime_type === 'application/pdf' || str_ends_with(strtolower($doc->file_name), '.pdf')) {
            $pdf = (new Parser)->parseContent($bytes);
            $pages = $pdf->getPages();
            $text = implode("\n\n", array_map(fn ($p): string => (string) $p->getText(), $pages));

            return [$text, count($pages)];
        }

        return [mb_convert_encoding($bytes, 'UTF-8', 'UTF-8'), null];
    }
}
