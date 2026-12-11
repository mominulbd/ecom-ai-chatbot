<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Inbox;

use App\Actions\Inbox\ContactQuery;
use App\Actions\Inbox\ConversationContext;
use App\Actions\Inbox\ExportContacts;
use App\Actions\Inbox\UpdateContact;
use App\Http\Controllers\Controller;
use App\Http\Requests\Inbox\ExportContactsRequest;
use App\Http\Requests\Inbox\ListContactsRequest;
use App\Http\Requests\Inbox\SyncTagsRequest;
use App\Http\Requests\Inbox\UpdateContactRequest;
use App\Http\Resources\Inbox\ContactResource;
use App\Http\Resources\Inbox\ConversationResource;
use App\Http\Resources\Inbox\NoteResource;
use App\Models\Contact;
use App\Models\Note;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Customers / Contacts CRM (Figma 09: list 34:141131, profile 35:33722).
 */
class CustomerController extends Controller
{
    public function index(ListContactsRequest $r, ContactQuery $query, ConversationContext $ctx): Response
    {
        $filters = $r->safe()->except(['cursor', 'per_page']);
        $page = $query->handle($r->user(), $filters)->cursorPaginate(min((int) $r->query('per_page', 30), 100))->withQueryString();

        return Inertia::render('inbox/customers/index', [
            'filters' => (object) $filters,
            'contacts' => ContactResource::collection($page),
            'stats' => fn () => $this->stats(),
            'views' => fn () => $this->viewCounts($r->user()->id),
            'tags' => fn () => $ctx->tags($r),
            'can' => ['export' => CurrentWorkspace::role()?->canManageWorkspace() === true],
        ]);
    }

    public function show(ListContactsRequest $r, Contact $contact, ConversationContext $ctx): Response
    {
        $conversations = $contact->conversations()->with(ConversationResource::RELATIONS)->latest('last_message_at')->limit(20)->get();
        $notes = Note::query()->whereIn('conversation_id', $conversations->pluck('id'))->with('author')->latest()->limit(20)->get();

        return Inertia::render('inbox/customers/show', [
            ...$ctx->contact($contact->id, $r),
            'conversations' => ConversationResource::collection($conversations)->resolve($r),
            'notes' => NoteResource::collection($notes)->resolve($r),
            'tags' => $ctx->tags($r),
            'can' => ['export' => CurrentWorkspace::role()?->canManageWorkspace() === true],
        ]);
    }

    public function update(UpdateContactRequest $r, Contact $contact, UpdateContact $action): RedirectResponse
    {
        $action->handle($contact, $r->validated());

        return back()->with('toast', __('inbox.toast.contact_saved'));
    }

    public function tags(SyncTagsRequest $r, Contact $contact, UpdateContact $action): RedirectResponse
    {
        $action->syncTags($contact, $r->validated('tag_ids'));

        return back();
    }

    public function export(ExportContactsRequest $r, ExportContacts $export): StreamedResponse
    {
        return $export->handle($r->user(), $r->safe()->except(['cursor', 'per_page']));
    }

    /**
     * KPI strip: total, repeat %, average LTV, risky (delivery success < 60 %).
     *
     * @return array<string, int|float>
     */
    private function stats(): array
    {
        $ws = CurrentWorkspace::id();
        $row = DB::selectOne(<<<'SQL'
            with s as (
                select c.id, c.created_at,
                    count(o.id) filter (where o.status in ('confirmed','packed','shipped','delivered','returned')) as orders,
                    coalesce(sum(o.total_minor) filter (where o.status in ('confirmed','packed','shipped','delivered')), 0) as spent,
                    count(o.id) filter (where o.status = 'delivered') as delivered,
                    count(o.id) filter (where o.status = 'returned') as returned
                from contacts c left join orders o on o.contact_id = c.id and o.workspace_id = c.workspace_id
                where c.workspace_id = ? and c.deleted_at is null
                group by c.id
            )
            select count(*) as total,
                count(*) filter (where created_at >= now() - interval '30 days') as new_30d,
                count(*) filter (where orders >= 2) as repeat,
                count(*) filter (where orders >= 1) as buyers,
                coalesce(avg(spent) filter (where orders >= 1), 0) as avg_ltv,
                count(*) filter (where delivered + returned > 0 and delivered::float / (delivered + returned) < 0.6) as risky
            from s
            SQL, [$ws]);

        return [
            'total' => (int) $row->total,
            'new_30d' => (int) $row->new_30d,
            'repeat' => (int) $row->repeat,
            'repeat_rate' => $row->total > 0 ? round($row->repeat / $row->total, 3) : 0,
            'avg_ltv_minor' => (int) round((float) $row->avg_ltv),
            'risky' => (int) $row->risky,
        ];
    }

    /**
     * @return array<string, int>
     */
    private function viewCounts(string $userId): array
    {
        return [
            'all' => Contact::query()->count(),
            'mine' => Contact::query()->whereHas('conversations', fn ($c) => $c->where('assignee_user_id', $userId))->count(),
            'new_7d' => Contact::query()->where('created_at', '>=', now()->subDays(7))->count(),
            'awaiting_reply' => Contact::query()->whereHas('conversations', fn ($c) => $c->where('status', '!=', 'closed')->where('last_message_direction', 'inbound'))->count(),
        ];
    }
}
