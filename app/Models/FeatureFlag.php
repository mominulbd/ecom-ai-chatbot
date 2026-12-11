<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Global feature flag (platform table). Evaluate with App\Support\Features.
 */
class FeatureFlag extends BaseModel
{
    protected function casts(): array
    {
        return [
            'enabled' => 'boolean',
            'rollout_percent' => 'integer',
            'is_kill_switch' => 'boolean',
        ];
    }

    /**
     * @return HasMany<FeatureFlagOverride, $this>
     */
    public function overrides(): HasMany
    {
        return $this->hasMany(FeatureFlagOverride::class);
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function updatedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }
}
