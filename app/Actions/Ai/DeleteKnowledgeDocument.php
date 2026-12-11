<?php

declare(strict_types=1);

namespace App\Actions\Ai;

use App\Models\KnowledgeDocument;
use App\Support\Audit;
use Illuminate\Support\Facades\Storage;
use Throwable;

/** Deletes a knowledge document, its chunks (cascade) and the stored file. */
final class DeleteKnowledgeDocument
{
    public function handle(KnowledgeDocument $doc): void
    {
        $asset = $doc->mediaAsset;
        Audit::record('knowledge.document_deleted', $doc, ['title' => $doc->title]);
        $doc->delete();

        if ($asset !== null) {
            try {
                Storage::disk($asset->disk)->delete($asset->storage_key);
            } catch (Throwable $e) {
                report($e);
            }
            $asset->delete();
        }
    }
}
