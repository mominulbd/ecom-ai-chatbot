<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\InvitationStatus;
use App\Enums\MemberRole;
use App\Models\Concerns\BelongsToWorkspace;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Pending workspace invitation. `token` stores sha256 of the emailed token.
 */
class Invitation extends BaseModel
{
    use BelongsToWorkspace;

    /** @var list<string> */
    protected $hidden = ['token'];

    protected function casts(): array
    {
        return [
            'role' => MemberRole::class,
            'status' => InvitationStatus::class,
            'expires_at' => 'datetime',
            'accepted_at' => 'datetime',
        ];
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function inviter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'inviter_id');
    }

    /**
     * Find a pending, unexpired invitation by the plain token from the email link (any workspace).
     */
    public static function findPendingByToken(string $plainToken): ?self
    {
        return CurrentWorkspace::bypass(fn (): ?self => self::query()
            ->where('token', hash('sha256', $plainToken))
            ->where('status', InvitationStatus::Pending)
            ->where('expires_at', '>', now())
            ->first());
    }
}
