<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToWorkspace;
use Database\Factories\ContactFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * A customer (CRM). Phone is E.164.
 */
class Contact extends BaseModel
{
    /** @use HasFactory<ContactFactory> */
    use BelongsToWorkspace, HasFactory, SoftDeletes;

    /** @var array<string, mixed> */
    protected $attributes = [
        'profile' => '{}',
    ];

    protected function casts(): array
    {
        return [
            'profile' => 'array',
            'last_seen_at' => 'datetime',
        ];
    }

    /**
     * @return HasMany<ContactIdentity, $this>
     */
    public function identities(): HasMany
    {
        return $this->hasMany(ContactIdentity::class);
    }

    /**
     * @return HasMany<Conversation, $this>
     */
    public function conversations(): HasMany
    {
        return $this->hasMany(Conversation::class);
    }

    /**
     * @return HasMany<Order, $this>
     */
    public function orders(): HasMany
    {
        return $this->hasMany(Order::class);
    }

    /**
     * @return HasMany<Comment, $this>
     */
    public function comments(): HasMany
    {
        return $this->hasMany(Comment::class);
    }

    /**
     * CRM tags on the contact (pivot `contact_tag`, added by the inbox domain). Attach with
     * `['workspace_id' => $contact->workspace_id]` pivot data.
     *
     * @return BelongsToMany<Tag, $this>
     */
    public function tags(): BelongsToMany
    {
        return $this->belongsToMany(Tag::class, 'contact_tag')->withPivot('workspace_id');
    }
}
