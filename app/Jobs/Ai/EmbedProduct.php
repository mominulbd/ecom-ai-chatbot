<?php

declare(strict_types=1);

namespace App\Jobs\Ai;

use App\Jobs\Concerns\InteractsWithWorkspace;
use App\Models\Product;
use App\Services\Ai\AiGateway;
use App\Services\Ai\AiUnavailable;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;

/**
 * Embeds a product (name, English name, category, tags, AI facts, variants, description) into products.embedding
 * for semantic product search (queue 'ai'). Dispatched automatically when a product's searchable fields change
 * (AiServiceProvider listens for Product saved); COMMERCE may also dispatch it directly.
 */
final class EmbedProduct implements ShouldBeUnique, ShouldQueue
{
    use InteractsWithWorkspace, Queueable;

    public int $tries = 3;

    /** @var list<int> */
    public array $backoff = [30, 120];

    public int $uniqueFor = 60;

    public function __construct(public string $productId, ?string $workspaceId = null)
    {
        $this->workspaceId = $workspaceId ?? CurrentWorkspace::id() ?? (string) DB::table('products')->where('id', $productId)->value('workspace_id');
        $this->onQueue('ai');
    }

    public function uniqueId(): string
    {
        return $this->productId;
    }

    public function handle(AiGateway $ai): void
    {
        $p = Product::query()->with('variants')->find($this->productId);
        if ($p === null) {
            return;
        }

        try {
            $e = $ai->embed([self::text($p)], purpose: 'embed');
        } catch (AiUnavailable $e) {
            report($e);

            return;
        }

        // Quiet save: the embedding itself must not re-trigger this job.
        $p->forceFill(['embedding' => $e->vectors[0], 'embedding_model' => $e->model])->saveQuietly();
    }

    public static function text(Product $p): string
    {
        $facts = collect((array) ($p->ai_facts ?? []))->map(fn ($f) => is_array($f) ? trim(($f['label'] ?? '').': '.($f['value'] ?? '')) : (string) $f)->filter()->implode('; ');

        return trim(implode("\n", array_filter([
            $p->name,
            $p->name_en ?? null,
            $p->category ? 'Category: '.$p->category : null,
            ! empty($p->tags) ? 'Tags: '.implode(', ', (array) $p->tags) : null,
            $facts !== '' ? 'Facts: '.$facts : null,
            $p->variants->isNotEmpty() ? 'Variants: '.$p->variants->pluck('title')->implode(', ') : null,
            $p->description ? mb_substr((string) $p->description, 0, 2000) : null,
        ])));
    }
}
