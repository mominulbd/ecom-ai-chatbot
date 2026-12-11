<?php

declare(strict_types=1);

namespace App\Actions\Inbox;

use App\Enums\ChannelType;
use App\Http\Resources\Core\MemberResource;
use App\Http\Resources\Inbox\ContactOrderResource;
use App\Http\Resources\Inbox\ContactResource;
use App\Http\Resources\Inbox\ConversationResource;
use App\Http\Resources\Inbox\MessageResource;
use App\Http\Resources\Inbox\NoteResource;
use App\Http\Resources\Inbox\TagResource;
use App\Models\Channel;
use App\Models\Contact;
use App\Models\Conversation;
use App\Models\Membership;
use App\Models\Tag;
use App\Models\WhatsappTemplate;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Http\Request;

/**
 * Shared read models for the inbox screens (web thread pane, API conversation detail).
 */
final class ConversationContext
{
    public const int THREAD_PAGE = 50;

    /**
     * Latest messages (oldest first for rendering) + the cursor for older history.
     *
     * @return array{data: array<int, mixed>, next_cursor: ?string}
     */
    public function messages(Conversation $c, Request $request): array
    {
        $page = $c->messages()->with('sender')->orderByDesc('sent_at')->orderByDesc('id')->cursorPaginate(self::THREAD_PAGE);

        return [
            'data' => array_reverse(MessageResource::collection($page->items())->resolve($request)),
            'next_cursor' => $page->nextCursor()?->encode(),
        ];
    }

    /**
     * @return array<int, mixed>
     */
    public function notes(Conversation $c, Request $request): array
    {
        return NoteResource::collection($c->notes()->with('author')->oldest()->get())->resolve($request);
    }

    /**
     * Contact with stats, identities (with channel names), tags and recent orders.
     *
     * @return array{contact: array<string, mixed>|null, orders: array<int, mixed>}
     */
    public function contact(?string $contactId, Request $request): array
    {
        $contact = $contactId
            ? ContactQuery::withStats(Contact::query()->with(['identities.channel', 'tags']))->find($contactId)
            : null;

        if (! $contact) {
            return ['contact' => null, 'orders' => []];
        }

        return [
            'contact' => ContactResource::make($contact)->resolve($request),
            'orders' => ContactOrderResource::collection($contact->orders()->with('items')->latest()->limit(10)->get())->resolve($request),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function conversation(Conversation $c, Request $request): array
    {
        return ConversationResource::make($c->loadMissing(ConversationResource::RELATIONS)->loadCount('orders'))->resolve($request);
    }

    /**
     * Approved WhatsApp templates of the conversation's number (for "send template" outside the 24 h window).
     *
     * @return list<array<string, mixed>>
     */
    public function templates(Conversation $c): array
    {
        if ($c->channel_type !== ChannelType::Whatsapp) {
            return [];
        }

        return array_values(WhatsappTemplate::query()->where('channel_id', $c->channel_id)->where('status', 'APPROVED')->orderBy('name')->get()
            ->map(fn (WhatsappTemplate $t) => [
                'id' => (string) $t->id,
                'name' => $t->name,
                'language' => $t->language,
                'category' => $t->category->value,
                'body' => self::templateBody((array) $t->components),
            ])->all());
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function tags(Request $request): array
    {
        return array_values(Tag::query()->orderBy('name')->get()->map(fn (Tag $t) => TagResource::make($t)->resolve($request))->all());
    }

    /**
     * Assignable members with their open-conversation load.
     *
     * @return list<array<string, mixed>>
     */
    public function members(Request $request): array
    {
        $loads = Conversation::query()->where('status', '!=', 'closed')->whereNotNull('assignee_user_id')
            ->groupBy('assignee_user_id')->selectRaw('assignee_user_id, count(*) as n')->toBase()->pluck('n', 'assignee_user_id');

        return array_values(Membership::query()->where('workspace_id', CurrentWorkspace::id())->with('user')->get()
            ->sortBy(fn (Membership $m) => $m->user->name)
            ->map(fn (Membership $m) => [...MemberResource::make($m)->resolve($request), 'open_count' => (int) ($loads[$m->user_id] ?? 0)])
            ->all());
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function channels(): array
    {
        return array_values(Channel::query()->orderBy('created_at')->get()->map(fn (Channel $ch) => [
            'id' => (string) $ch->id,
            'name' => $ch->name,
            'type' => $ch->type->value,
            'status' => $ch->status->value,
        ])->all());
    }

    /**
     * @param  array<mixed>  $components
     */
    private static function templateBody(array $components): ?string
    {
        if (isset($components['body']['text'])) {
            return (string) $components['body']['text'];
        }
        foreach ($components as $part) {
            if (is_array($part) && strtoupper((string) ($part['type'] ?? '')) === 'BODY') {
                return (string) ($part['text'] ?? '');
            }
        }

        return null;
    }
}
