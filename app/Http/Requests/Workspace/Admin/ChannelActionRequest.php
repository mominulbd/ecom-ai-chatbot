<?php

declare(strict_types=1);

namespace App\Http\Requests\Workspace\Admin;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Admin console · force resubscribe / notify tenant on one channel: the reason is required and audited.
 */
class ChannelActionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('platform-admin') ?? false;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'reason' => ['required', 'string', 'min:5', 'max:500'],
        ];
    }
}
