<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\ChannelType;
use App\Enums\ReplyActor;
use App\Models\Concerns\BelongsToWorkspace;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * FB Page / IG post comment with public and private reply state.
 */
class Comment extends BaseModel
{
    use BelongsToWorkspace;

    protected function casts(): array
    {
        return [
            'channel_type' => ChannelType::class,
            'public_reply_by' => ReplyActor::class,
            'private_reply_by' => ReplyActor::class,
            'is_hidden' => 'boolean',
            'is_own' => 'boolean',
            'public_replied_at' => 'datetime',
            'private_replied_at' => 'datetime',
            'commented_at' => 'datetime',
        ];
    }

    /**
     * @return BelongsTo<Channel, $this>
     */
    public function channel(): BelongsTo
    {
        return $this->belongsTo(Channel::class);
    }

    /**
     * @return BelongsTo<Contact, $this>
     */
    public function contact(): BelongsTo
    {
        return $this->belongsTo(Contact::class);
    }

    /**
     * @return BelongsTo<Conversation, $this>
     */
    public function privateReplyConversation(): BelongsTo
    {
        return $this->belongsTo(Conversation::class, 'private_reply_conversation_id');
    }
}
