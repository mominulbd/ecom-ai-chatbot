<?php

declare(strict_types=1);

namespace App\Actions\Inbox;

use App\Enums\AiMode;
use App\Enums\ConversationStatus;
use App\Enums\MessageDirection;
use App\Http\Resources\Inbox\ConversationResource;
use App\Models\Conversation;
use App\Models\User;
use App\Support\BanglaDigits;
use Illuminate\Database\Eloquent\Builder;

/**
 * The unified inbox list query (filters shared by web and API).
 *
 * Filters: view (all | mine | unassigned | needs_human | ai | pending | resolved), status (open | pending | closed),
 * channel (messenger | instagram | whatsapp), channel_id, assignee_id, ai_mode (ai | human), tag_id, unread (bool),
 * q (name / phone / last message), sort (recent | waiting).
 */
final class ConversationQuery
{
    public const array VIEWS = ['all', 'mine', 'unassigned', 'needs_human', 'ai', 'pending', 'resolved'];

    /**
     * @param  array<string, mixed>  $f
     * @return Builder<Conversation>
     */
    public function handle(User $actor, array $f): Builder
    {
        $q = Conversation::query()->with(ConversationResource::RELATIONS)->withCount('orders');
        $view = $f['view'] ?? 'all';

        if (! empty($f['status'])) {
            $q->where('status', $f['status']);
        } elseif ($view === 'resolved') {
            $q->where('status', ConversationStatus::Closed);
        } elseif ($view === 'pending') {
            $q->where('status', ConversationStatus::Pending);
        } else {
            $q->where('status', '!=', ConversationStatus::Closed);
        }

        match ($view) {
            'mine' => $q->where('assignee_user_id', $actor->id),
            'unassigned' => $q->whereNull('assignee_user_id'),
            'needs_human' => $q->where('ai_mode', AiMode::Human)->where('last_message_direction', MessageDirection::Inbound),
            'ai' => $q->where('ai_mode', AiMode::Ai),
            default => null,
        };

        $q->when($f['channel'] ?? null, fn ($q, $v) => $q->where('channel_type', $v))
            ->when($f['channel_id'] ?? null, fn ($q, $v) => $q->where('channel_id', $v))
            ->when($f['assignee_id'] ?? null, fn ($q, $v) => $v === 'none' ? $q->whereNull('assignee_user_id') : $q->where('assignee_user_id', $v))
            ->when($f['ai_mode'] ?? null, fn ($q, $v) => $q->where('ai_mode', $v))
            ->when($f['tag_id'] ?? null, fn ($q, $v) => $q->whereHas('tags', fn ($t) => $t->whereKey($v)))
            ->when(filter_var($f['unread'] ?? false, FILTER_VALIDATE_BOOL), fn ($q) => $q->where('unread_count', '>', 0));

        if (filled($f['q'] ?? null)) {
            $term = '%'.str_replace(['%', '_'], ['\%', '\_'], trim((string) $f['q'])).'%';
            $digits = preg_replace('/\D+/', '', BanglaDigits::toLatin((string) $f['q']));
            $q->where(function (Builder $w) use ($term, $digits): void {
                $w->where('last_message_preview', 'ilike', $term)
                    ->orWhereHas('contact', function (Builder $c) use ($term, $digits): void {
                        $c->where('display_name', 'ilike', $term);
                        if (strlen((string) $digits) >= 4) {
                            $c->orWhere('phone', 'like', '%'.ltrim((string) $digits, '0').'%');
                        }
                    });
            });
        }

        if (($f['sort'] ?? 'recent') === 'waiting') {
            return $q->orderBy('last_message_at')->orderBy('id');
        }

        return $q->orderByDesc('last_message_at')->orderByDesc('id');
    }
}
