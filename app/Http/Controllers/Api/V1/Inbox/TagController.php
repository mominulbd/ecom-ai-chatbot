<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Inbox;

use App\Actions\Inbox\ManageTags;
use App\Http\Controllers\Controller;
use App\Http\Requests\Inbox\InboxRequest;
use App\Http\Requests\Inbox\TagRequest;
use App\Http\Resources\Inbox\TagResource;
use App\Models\Tag;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;

/**
 * Workspace tags (conversations and contacts).
 *
 * @tags Inbox
 */
class TagController extends Controller
{
    /**
     * List tags.
     */
    public function index(InboxRequest $r): AnonymousResourceCollection
    {
        return TagResource::collection(Tag::query()->withCount(['conversations', 'contacts'])->orderBy('name')->get());
    }

    /**
     * Create a tag (any member). An existing tag with the same name returns 422.
     */
    public function store(TagRequest $r, ManageTags $tags): JsonResponse
    {
        return TagResource::make($tags->create(['name' => $r->validated('name'), 'color' => $r->validated('color')]))->response()->setStatusCode(201);
    }

    /**
     * Rename / recolour a tag (owner, admin).
     */
    public function update(TagRequest $r, Tag $tag, ManageTags $tags): TagResource
    {
        return TagResource::make($tags->update($tag, $r->validated()));
    }

    /**
     * Delete a tag (owner, admin).
     */
    public function destroy(TagRequest $r, Tag $tag, ManageTags $tags): Response
    {
        $tags->delete($tag);

        return response()->noContent();
    }
}
