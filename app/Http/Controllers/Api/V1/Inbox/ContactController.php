<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Inbox;

use App\Actions\Inbox\ContactQuery;
use App\Actions\Inbox\ConversationContext;
use App\Actions\Inbox\ExportContacts;
use App\Actions\Inbox\UpdateContact;
use App\Http\Controllers\Controller;
use App\Http\Requests\Inbox\ExportContactsRequest;
use App\Http\Requests\Inbox\InboxRequest;
use App\Http\Requests\Inbox\ListContactsRequest;
use App\Http\Requests\Inbox\SyncTagsRequest;
use App\Http\Requests\Inbox\UpdateContactRequest;
use App\Http\Resources\Inbox\ContactResource;
use App\Http\Resources\Inbox\ConversationResource;
use App\Models\Contact;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Customers (CRM contacts).
 *
 * @tags Customers
 */
class ContactController extends Controller
{
    /**
     * List customers.
     *
     * Cursor-paginated, recently active first. Includes order count, LTV and delivery success rate.
     */
    public function index(ListContactsRequest $r, ContactQuery $query): AnonymousResourceCollection
    {
        return ContactResource::collection($query->handle($r->user(), $r->safe()->except(['cursor', 'per_page']))
            ->cursorPaginate(min((int) $r->query('per_page', 30), 100)));
    }

    /**
     * Show a customer.
     *
     * Profile, identities across channels, tags, recent orders and conversations.
     */
    public function show(InboxRequest $r, Contact $contact, ConversationContext $ctx): JsonResponse
    {
        $data = $ctx->contact($contact->id, $r);

        return response()->json(['data' => [
            ...$data['contact'],
            'orders' => $data['orders'],
            'conversations' => ConversationResource::collection(
                $contact->conversations()->with(ConversationResource::RELATIONS)->latest('last_message_at')->limit(20)->get(),
            )->resolve($r),
        ]]);
    }

    /**
     * Update a customer.
     */
    public function update(UpdateContactRequest $r, Contact $contact, UpdateContact $action): ContactResource
    {
        $action->handle($contact, $r->validated());

        return ContactResource::make(ContactQuery::withStats(Contact::query()->with(['identities', 'tags']))->findOrFail($contact->id));
    }

    /**
     * Replace the customer's tags.
     */
    public function tags(SyncTagsRequest $r, Contact $contact, UpdateContact $action): ContactResource
    {
        return ContactResource::make($action->syncTags($contact, $r->validated('tag_ids'))->load(['identities', 'tags']));
    }

    /**
     * Export customers (CSV, owner/admin).
     */
    public function export(ExportContactsRequest $r, ExportContacts $export): StreamedResponse
    {
        return $export->handle($r->user(), $r->safe()->except(['cursor', 'per_page']));
    }
}
