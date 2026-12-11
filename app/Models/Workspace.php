<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\MemberRole;
use App\Enums\WorkspaceStatus;
use Carbon\CarbonImmutable;
use Database\Factories\WorkspaceFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * The tenant. Not itself tenant-scoped.
 *
 * @property string $id
 * @property string $name
 * @property string $slug
 * @property string|null $logo_url
 * @property string|null $business_type
 * @property string|null $phone
 * @property string $timezone
 * @property string $default_locale
 * @property WorkspaceStatus $status
 * @property string|null $suspended_reason
 * @property string $plan
 * @property array<string, mixed> $settings
 * @property string|null $owner_id
 * @property CarbonImmutable|null $last_active_at
 * @property CarbonImmutable|null $onboarded_at
 * @property-read Membership|null $membership pivot when loaded through User::workspaces()
 */
class Workspace extends BaseModel
{
    /** @use HasFactory<WorkspaceFactory> */
    use HasFactory, SoftDeletes;

    protected $attributes = [
        'settings' => '{}',
    ];

    protected function casts(): array
    {
        return [
            'status' => WorkspaceStatus::class,
            'settings' => 'array',
            'last_active_at' => 'datetime',
            'onboarded_at' => 'datetime',
        ];
    }

    /**
     * @return BelongsToMany<User, $this, Membership, 'membership'>
     */
    public function members(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'workspace_user')
            ->using(Membership::class)
            ->as('membership')
            ->withPivot(['id', 'role', 'availability', 'last_active_at'])
            ->withTimestamps();
    }

    /**
     * @return HasMany<Membership, $this>
     */
    public function memberships(): HasMany
    {
        return $this->hasMany(Membership::class);
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_id');
    }

    /**
     * @return HasMany<Invitation, $this>
     */
    public function invitations(): HasMany
    {
        return $this->hasMany(Invitation::class);
    }

    /**
     * @return HasMany<Channel, $this>
     */
    public function channels(): HasMany
    {
        return $this->hasMany(Channel::class);
    }

    /**
     * @return HasOne<AiSetting, $this>
     */
    public function aiSettings(): HasOne
    {
        return $this->hasOne(AiSetting::class);
    }

    /**
     * The billing pass (billing feature). Use App\Services\Billing\Entitlements for limits.
     *
     * @return HasOne<Subscription, $this>
     */
    public function subscription(): HasOne
    {
        return $this->hasOne(Subscription::class)->withoutGlobalScopes();
    }

    public function isActive(): bool
    {
        return $this->status === WorkspaceStatus::Active;
    }

    /**
     * Add (or update) a member with the given role.
     */
    public function addMember(User $user, MemberRole $role = MemberRole::Agent): Membership
    {
        /** @var Membership */
        return Membership::query()->updateOrCreate(
            ['workspace_id' => $this->getKey(), 'user_id' => $user->getKey()],
            ['role' => $role],
        );
    }

    /**
     * Atomically increment a per-workspace counter and return the new value.
     * `order` numbers start at 1001 (the first call returns 1001).
     */
    public function nextSequence(string $name, int $start = 1): int
    {
        $initial = $name === 'order' && $start === 1 ? 1001 : $start;

        $row = DB::selectOne(
            'INSERT INTO workspace_sequences (id, workspace_id, name, value) VALUES (?, ?, ?, ?)
             ON CONFLICT (workspace_id, name) DO UPDATE SET value = workspace_sequences.value + 1
             RETURNING value',
            [(string) Str::uuid7(), $this->getKey(), $name, $initial],
        );

        return (int) $row->value;
    }
}
