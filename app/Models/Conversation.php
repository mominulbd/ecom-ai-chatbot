<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\AiMode;
use App\Enums\ChannelType;
use App\Enums\ConversationStatus;
use App\Enums\MessageDirection;
use App\Models\Concerns\BelongsToWorkspace;
use Database\Factories\ConversationFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A DM thread (messenger | instagram | whatsapp). One non-closed thread per contact identity.
 */
class Conversation extends BaseModel
{
    /** @use HasFactory<ConversationFactory> */
    use BelongsToWorkspace, HasFactory;

    /**
     * Mirrors the column defaults so a freshly created model has them before it is re-read.
     *
     * @var array<string, mixed>
     */
    protected $attributes = [
        'status' => 'open',
        'ai_mode' => 'ai',
    ];

    protected function casts(): array
    {
        return [
            'channel_type' => ChannelType::class,
            'status' => ConversationStatus::class,
            'ai_mode' => AiMode::class,
            'last_message_direction' => MessageDirection::class,
            'handoff_at' => 'datetime',
            'last_message_at' => 'datetime',
            'last_customer_message_at' => 'datetime',
            'closed_at' => 'datetime',
            'unread_count' => 'integer',
        ];
    }

    /**
     * @return BelongsTo<Contact, $this>
     */
    public function contact(): BelongsTo
    {
        return $this->belongsTo(Contact::class);
    }

    /**
     * @return BelongsTo<ContactIdentity, $this>
     */
    public function contactIdentity(): BelongsTo
    {
        return $this->belongsTo(ContactIdentity::class);
    }

    /**
     * @return BelongsTo<Channel, $this>
     */
    public function channel(): BelongsTo
    {
        return $this->belongsTo(Channel::class);
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assignee_user_id');
    }

    /**
     * @return HasMany<Message, $this>
     */
    public function messages(): HasMany
    {
        return $this->hasMany(Message::class);
    }

    /**
     * @return HasMany<Note, $this>
     */
    public function notes(): HasMany
    {
        return $this->hasMany(Note::class);
    }

    /**
     * @return HasMany<Order, $this>
     */
    public function orders(): HasMany
    {
        return $this->hasMany(Order::class);
    }

    /**
     * @return BelongsToMany<Tag, $this, ConversationTag>
     */
    public function tags(): BelongsToMany
    {
        return $this->belongsToMany(Tag::class, 'conversation_tag')->using(ConversationTag::class)->withPivot('workspace_id');
    }

    /**
     * The 24h customer-service window is open (messages may be sent without a template).
     */
    public function windowOpen(): bool
    {
        return $this->last_customer_message_at !== null && $this->last_customer_message_at->gt(now()->subDay());
    }
}
