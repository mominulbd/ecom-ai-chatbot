<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Admin;

use App\Enums\ActorType;
use App\Models\EvalSet;
use App\Models\User;
use App\Support\Audit;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Create an eval set, optionally with cases from a JSON import. Audited.
 */
final class CreateEvalSet
{
    public function __construct(private readonly ImportEvalCases $import) {}

    /**
     * @param  array{name: string, description?: string|null, cases?: list<array<string, mixed>>}  $data
     */
    public function handle(User $actor, array $data): EvalSet
    {
        return DB::transaction(function () use ($actor, $data): EvalSet {
            $set = EvalSet::query()->create([
                'name' => trim($data['name']),
                'slug' => self::uniqueSlug($data['name']),
                'description' => trim((string) ($data['description'] ?? '')),
                'created_by' => $actor->id,
            ]);

            Audit::record('eval.set_created', $set, ['name' => $set->name, 'cases' => count($data['cases'] ?? [])],
                actor: ActorType::PlatformAdmin);

            if (($data['cases'] ?? []) !== []) {
                $this->import->handle($set, $data['cases']);
            }

            return $set;
        });
    }

    public static function uniqueSlug(string $name): string
    {
        $base = Str::slug($name) ?: 'eval-set';
        $slug = $base;
        $i = 2;

        while (EvalSet::query()->where('slug', $slug)->exists()) {
            $slug = $base.'-'.$i++;
        }

        return $slug;
    }
}
