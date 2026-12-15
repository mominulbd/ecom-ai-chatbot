<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\Locale;
use App\Enums\MemberRole;
use Carbon\CarbonImmutable;
use Database\Factories\UserFactory;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Fortify\Contracts\PasskeyUser;
use Laravel\Fortify\PasskeyAuthenticatable;
use Laravel\Fortify\TwoFactorAuthenticatable;
use Laravel\Sanctum\HasApiTokens;

/**
 * @property string $id
 * @property string $name
 * @property string $email
 * @property CarbonImmutable|null $email_verified_at
 * @property string|null $password
 * @property string|null $avatar_url
 * @property Locale $locale
 * @property bool $is_platform_admin
 * @property string|null $current_workspace_id
 * @property string|null $google_id
 * @property CarbonImmutable|null $last_login_at
 * @property string|null $two_factor_secret
 * @property string|null $two_factor_recovery_codes
 * @property CarbonImmutable|null $two_factor_confirmed_at
 * @property string|null $remember_token
 * @property CarbonImmutable|null $created_at
 * @property CarbonImmutable|null $updated_at
 * @property-read Collection<int, Workspace> $workspaces
 * @property-read Membership|null $membership pivot when loaded through Workspace::members()
 */
#[Hidden(['password', 'two_factor_secret', 'two_factor_recovery_codes', 'remember_token', 'google_id'])]
class User extends Authenticatable implements MustVerifyEmail, PasskeyUser
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, HasUuids, Notifiable, PasskeyAuthenticatable, TwoFactorAuthenticatable;

    /** @var list<string> */
    protected $fillable = ['name', 'email', 'password', 'avatar_url', 'locale', 'google_id', 'email_verified_at'];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'last_login_at' => 'datetime',
            'password' => 'hashed',
            'two_factor_confirmed_at' => 'datetime',
            'locale' => Locale::class,
            'is_platform_admin' => 'boolean',
        ];
    }

    /**
     * @return BelongsToMany<Workspace, $this, Membership, 'membership'>
     */
    public function workspaces(): BelongsToMany
    {
        return $this->belongsToMany(Workspace::class, 'workspace_user')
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
     * @return BelongsTo<Workspace, $this>
     */
    public function currentWorkspace(): BelongsTo
    {
        return $this->belongsTo(Workspace::class, 'current_workspace_id');
    }

    /**
     * @return HasMany<Device, $this>
     */
    public function devices(): HasMany
    {
        return $this->hasMany(Device::class);
    }

    /**
     * @return HasOne<PlatformAdmin, $this>
     */
    public function platformAdmin(): HasOne
    {
        return $this->hasOne(PlatformAdmin::class);
    }

    public function membershipIn(Workspace|string $workspace): ?Membership
    {
        $id = $workspace instanceof Workspace ? $workspace->getKey() : $workspace;

        if ($this->relationLoaded('memberships')) {
            return $this->memberships->firstWhere('workspace_id', $id);
        }

        return $this->memberships()->where('workspace_id', $id)->first();
    }

    /**
     * The user's role in the workspace, or null when not a member.
     */
    public function roleIn(Workspace|string $workspace): ?MemberRole
    {
        return $this->membershipIn($workspace)?->role;
    }

    public function isMemberOf(Workspace|string $workspace): bool
    {
        return $this->membershipIn($workspace) !== null;
    }

    /**
     * Platform (operator) admin with console access. A deactivated `platform_admins` row revokes access;
     * a flagged user without a row (legacy seed) keeps it.
     */
    public function isPlatformAdmin(): bool
    {
        if (! $this->is_platform_admin) {
            return false;
        }

        return $this->platformAdmin?->deactivated_at === null;
    }

    /**
     * Route private broadcast notifications to `user.{id}`.
     */
    public function receivesBroadcastNotificationsOn(): string
    {
        return 'user.'.$this->getKey();
    }
}
