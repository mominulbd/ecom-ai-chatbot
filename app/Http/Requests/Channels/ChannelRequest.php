<?php

declare(strict_types=1);

namespace App\Http\Requests\Channels;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;

/**
 * Base for channel management requests: owners and admins only (`manage-workspace`).
 */
class ChannelRequest extends FormRequest
{
    public function authorize(): bool
    {
        return Gate::allows('manage-workspace');
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [];
    }
}
