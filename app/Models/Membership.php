<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\Availability;
use App\Enums\MemberRole;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\Pivot;

/**
 * A user's membership in a workspace (table `workspace_user`). Not tenant-scoped: it is the
 * authorization source and is queried across workspaces by user.
 *
 * @property string $id
 * @property string $workspace_id
 * @property string $user_id
 * @property MemberRole $role
 * @property Availability $availability
 * @property CarbonImmutable|null $last_active_at
 * @property array<string, array<string, bool>>|null $notification_preferences per event kind: {in_app, email, push}
 * @property-read User $user
 * @property-read Workspace|null $workspace null once the workspace is soft-deleted
 */
class Membership extends Pivot
{
    use HasUuids;

    protected $table = 'workspace_user';

    public $incrementing = false;

    protected $keyType = 'string';

    /** @var list<string> */
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'role' => MemberRole::class,
            'availability' => Availability::class,
            'last_active_at' => 'datetime',
            'notification_preferences' => 'array',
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
     * @return BelongsTo<Workspace, $this>
     */
    public function workspace(): BelongsTo
    {
        return $this->belongsTo(Workspace::class);
    }
}
