<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToWorkspace;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

/**
 * Conversation tag.
 */
class Tag extends BaseModel
{
    use BelongsToWorkspace;

    /**
     * @return BelongsToMany<Conversation, $this, ConversationTag>
     */
    public function conversations(): BelongsToMany
    {
        return $this->belongsToMany(Conversation::class, 'conversation_tag')->using(ConversationTag::class)->withPivot('workspace_id');
    }

    /**
     * Contacts carrying this tag (pivot `contact_tag`, added by the inbox domain).
     *
     * @return BelongsToMany<Contact, $this>
     */
    public function contacts(): BelongsToMany
    {
        return $this->belongsToMany(Contact::class, 'contact_tag')->withPivot('workspace_id');
    }
}
