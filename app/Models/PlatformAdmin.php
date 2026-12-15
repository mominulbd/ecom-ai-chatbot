<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\PlatformRole;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Operator (admin console) role for a platform admin user. `users.is_platform_admin` is the gate;
 * a row with `deactivated_at` set revokes admin access (User::isPlatformAdmin()).
 *
 * @property string $id
 * @property string $user_id
 * @property PlatformRole $role
 * @property CarbonImmutable|null $deactivated_at
 * @property string|null $deactivated_reason
 */
class PlatformAdmin extends BaseModel
{
    protected function casts(): array
    {
        return [
            'role' => PlatformRole::class,
            'deactivated_at' => 'datetime',
        ];
    }

    public function isActive(): bool
    {
        return $this->deactivated_at === null;
    }

    public function isSuperAdmin(): bool
    {
        return $this->isActive() && $this->role === PlatformRole::SuperAdmin;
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
