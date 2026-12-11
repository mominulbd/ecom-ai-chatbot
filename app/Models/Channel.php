<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\ChannelStatus;
use App\Enums\ChannelType;
use App\Models\Concerns\BelongsToWorkspace;
use Database\Factories\ChannelFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A connected channel (legacy `channel_connections`). The access token uses the encrypted cast and is hidden.
 */
class Channel extends BaseModel
{
    /** @use HasFactory<ChannelFactory> */
    use BelongsToWorkspace, HasFactory;

    /** @var list<string> */
    protected $hidden = ['access_token', 'refresh_token'];

    /** @var array<string, mixed> */
    protected $attributes = [
        'status' => 'active',
        'scopes' => '[]',
        'settings' => '{}',
    ];

    protected function casts(): array
    {
        return [
            'type' => ChannelType::class,
            'status' => ChannelStatus::class,
            'access_token' => 'encrypted',
            'token_expires_at' => 'datetime',
            // TikTok: refresh token (1 year) + expiry, added by the tiktok migration.
            'refresh_token' => 'encrypted',
            'refresh_token_expires_at' => 'datetime',
            'scopes' => 'array',
            'ai_enabled' => 'boolean',
            'webhook_subscribed' => 'boolean',
            'health' => 'array',
            'settings' => 'array',
            'last_event_at' => 'datetime',
            'last_error_at' => 'datetime',
            'connected_at' => 'datetime',
            'disconnected_at' => 'datetime',
        ];
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function connectedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'connected_by');
    }

    /**
     * @return HasMany<Conversation, $this>
     */
    public function conversations(): HasMany
    {
        return $this->hasMany(Conversation::class);
    }

    /**
     * @return HasMany<Message, $this>
     */
    public function messages(): HasMany
    {
        return $this->hasMany(Message::class);
    }

    /**
     * @return HasMany<ContactIdentity, $this>
     */
    public function contactIdentities(): HasMany
    {
        return $this->hasMany(ContactIdentity::class);
    }

    /**
     * @return HasMany<Comment, $this>
     */
    public function comments(): HasMany
    {
        return $this->hasMany(Comment::class);
    }

    /**
     * @return HasMany<WhatsappTemplate, $this>
     */
    public function whatsappTemplates(): HasMany
    {
        return $this->hasMany(WhatsappTemplate::class);
    }

    public function isLive(): bool
    {
        return $this->disconnected_at === null && $this->status === ChannelStatus::Active;
    }
}
