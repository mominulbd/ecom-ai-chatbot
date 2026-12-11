<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\PlatformRole;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Operator (admin console) role for a platform admin user. `users.is_platform_admin` is the gate.
 */
class PlatformAdmin extends BaseModel
{
    protected function casts(): array
    {
        return [
            'role' => PlatformRole::class,
        ];
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
