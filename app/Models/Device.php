<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\DevicePlatform;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Mobile/web push registration of a user (FCM/APNs token).
 */
class Device extends BaseModel
{
    /** @var list<string> */
    protected $hidden = ['push_token', 'push_token_hash'];

    protected function casts(): array
    {
        return [
            'platform' => DevicePlatform::class,
            'last_seen_at' => 'datetime',
            'push_token' => 'encrypted',
        ];
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
