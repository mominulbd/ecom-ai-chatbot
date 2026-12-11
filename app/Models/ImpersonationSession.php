<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\ImpersonationMode;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Time-boxed support impersonation of a workspace by a platform admin.
 */
class ImpersonationSession extends BaseModel
{
    public const UPDATED_AT = null;

    protected function casts(): array
    {
        return [
            'mode' => ImpersonationMode::class,
            'started_at' => 'datetime',
            'expires_at' => 'datetime',
            'ended_at' => 'datetime',
        ];
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function admin(): BelongsTo
    {
        return $this->belongsTo(User::class, 'admin_user_id');
    }

    /**
     * @return BelongsTo<Workspace, $this>
     */
    public function workspace(): BelongsTo
    {
        return $this->belongsTo(Workspace::class);
    }
}
