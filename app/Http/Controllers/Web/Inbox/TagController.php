<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Inbox;

use App\Actions\Inbox\ManageTags;
use App\Http\Controllers\Controller;
use App\Http\Requests\Inbox\TagRequest;
use App\Models\Tag;
use Illuminate\Http\RedirectResponse;

class TagController extends Controller
{
    public function store(TagRequest $r, ManageTags $tags): RedirectResponse
    {
        $tag = $tags->create(['name' => $r->validated('name'), 'color' => $r->validated('color')]);

        return back()->with('toast', __('inbox.toast.tag_created', ['name' => $tag->name]));
    }

    public function update(TagRequest $r, Tag $tag, ManageTags $tags): RedirectResponse
    {
        $tags->update($tag, $r->validated());

        return back()->with('toast', __('inbox.toast.tag_updated'));
    }

    public function destroy(TagRequest $r, Tag $tag, ManageTags $tags): RedirectResponse
    {
        $tags->delete($tag);

        return back()->with('toast', __('inbox.toast.tag_deleted'));
    }
}
