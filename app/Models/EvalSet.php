<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Golden conversation set used to compare models and gate prompt changes (platform table, no tenant scope).
 *
 * @property string $id
 * @property string $name
 * @property string $slug
 * @property string $description
 * @property array<string, int> $language_mix
 */
class EvalSet extends BaseModel
{
    protected function casts(): array
    {
        return [
            'language_mix' => 'array',
        ];
    }

    /**
     * @return HasMany<EvalCase, $this>
     */
    public function cases(): HasMany
    {
        return $this->hasMany(EvalCase::class)->orderBy('position')->orderBy('created_at');
    }

    /**
     * @return HasMany<EvalRun, $this>
     */
    public function runs(): HasMany
    {
        return $this->hasMany(EvalRun::class);
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /** Recompute the language mix (percent per input language) from the cases. */
    public function refreshLanguageMix(): void
    {
        $counts = $this->cases()->toBase()->reorder()->selectRaw('language, count(*) as n')->groupBy('language')->pluck('n', 'language');
        $total = max(1, (int) $counts->sum());

        $this->forceFill([
            'language_mix' => $counts->map(fn ($n): int => (int) round(((int) $n / $total) * 100))->sortDesc()->all(),
        ])->save();
    }
}
