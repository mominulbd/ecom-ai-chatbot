<?php

declare(strict_types=1);

namespace App\Http\Requests\Channels;

use Illuminate\Support\Facades\Gate;

/**
 * Read-only channel status (any member: agents see which channels are healthy).
 */
class ViewChannelsRequest extends ChannelRequest
{
    public function authorize(): bool
    {
        return Gate::allows('access-workspace');
    }
}
