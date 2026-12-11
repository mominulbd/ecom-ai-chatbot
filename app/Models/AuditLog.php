<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\ActorType;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Append-only audit trail. workspace_id null = platform-level action. Write with App\Support\Audit::record().
 */
class AuditLog extends BaseModel
{
    public const UPDATED_AT = null;

    protected function casts(): array
    {
        return [
            'actor_type' => ActorType::class,
            'diff' => 'array',
        ];
    }

    /**
     * @return BelongsTo<Workspace, $this>
     */
    public function workspace(): BelongsTo
    {
        return $this->belongsTo(Workspace::class);
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function actor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'actor_user_id');
    }

    /**
     * @return BelongsTo<ImpersonationSession, $this>
     */
    public function impersonation(): BelongsTo
    {
        return $this->belongsTo(ImpersonationSession::class, 'impersonation_id');
    }
}
