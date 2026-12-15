<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\InvitationStatus;
use App\Enums\PlatformRole;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Emailed invitation to join the admin console with a role (platform table, no tenant scope).
 * `token` stores sha256 of the emailed token.
 *
 * @property string $id
 * @property string $email
 * @property PlatformRole $role
 * @property InvitationStatus $status
 * @property string|null $reason
 * @property string|null $invited_by
 * @property CarbonImmutable $expires_at
 * @property CarbonImmutable|null $accepted_at
 * @property CarbonImmutable|null $last_sent_at
 * @property CarbonImmutable|null $created_at
 */
class PlatformAdminInvitation extends BaseModel
{
    public const int TTL_DAYS = 7;

    /** @var list<string> */
    protected $hidden = ['token'];

    protected function casts(): array
    {
        return [
            'role' => PlatformRole::class,
            'status' => InvitationStatus::class,
            'expires_at' => 'datetime',
            'accepted_at' => 'datetime',
            'last_sent_at' => 'datetime',
        ];
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function inviter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'invited_by');
    }

    /**
     * @param  Builder<self>  $query
     * @return Builder<self>
     */
    public function scopePending(Builder $query): Builder
    {
        return $query->where('status', InvitationStatus::Pending);
    }

    public function isExpired(): bool
    {
        return $this->expires_at->isPast();
    }

    public static function findByToken(string $plainToken): ?self
    {
        return self::query()->with('inviter:id,name,email')->where('token', hash('sha256', $plainToken))->first();
    }
}
