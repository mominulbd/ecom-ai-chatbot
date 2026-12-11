<?php

declare(strict_types=1);

namespace App\Actions\Ai;

use App\Enums\KnowledgeDocStatus;
use App\Enums\MediaKind;
use App\Enums\MediaStatus;
use App\Exceptions\DomainException;
use App\Jobs\Ai\ProcessKnowledgeDocument;
use App\Models\KnowledgeDocument;
use App\Models\MediaAsset;
use App\Models\User;
use App\Support\Audit;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;

/**
 * Stores an uploaded knowledge document (S3 / the configured disk) as a media asset + knowledge_documents row and
 * queues ProcessKnowledgeDocument (extract → chunk → embed).
 */
final class UploadKnowledgeDocument
{
    public function handle(User $actor, UploadedFile $file, ?string $title = null): KnowledgeDocument
    {
        if (Gate::denies('billing.add-knowledge')) {
            throw DomainException::make('PLAN_LIMIT_REACHED', __('ai.knowledge.errors.plan_limit'), 402);
        }

        $disk = (string) config('ai-engine.knowledge.disk', config('filesystems.default'));
        $workspaceId = CurrentWorkspace::id();
        $name = $file->getClientOriginalName() ?: 'document';
        $key = $file->storeAs('knowledge/'.$workspaceId, Str::uuid7()->toString().'.'.($file->getClientOriginalExtension() ?: 'bin'), $disk);

        $doc = DB::transaction(function () use ($actor, $file, $title, $disk, $name, $key): KnowledgeDocument {
            $asset = MediaAsset::query()->create([
                'kind' => MediaKind::File,
                'purpose' => 'knowledge_document',
                'disk' => $disk,
                'bucket' => (string) (config("filesystems.disks.{$disk}.bucket") ?? $disk),
                'storage_key' => (string) $key,
                'file_name' => $name,
                'mime_type' => (string) ($file->getMimeType() ?: 'application/octet-stream'),
                'size_bytes' => (int) $file->getSize(),
                'status' => MediaStatus::Ready,
                'created_by' => $actor->id,
            ]);

            $doc = KnowledgeDocument::query()->create([
                'title' => filled($title) ? trim((string) $title) : (string) pathinfo($name, PATHINFO_FILENAME),
                'media_asset_id' => $asset->id,
                'file_name' => $name,
                'mime_type' => $asset->mime_type,
                'size_bytes' => $asset->size_bytes,
                'status' => KnowledgeDocStatus::Uploaded,
                'created_by' => $actor->id,
            ]);
            Audit::record('knowledge.document_uploaded', $doc);

            return $doc;
        });

        ProcessKnowledgeDocument::dispatch((string) $doc->id);

        return $doc;
    }
}
