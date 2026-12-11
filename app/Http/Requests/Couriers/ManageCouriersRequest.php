<?php

declare(strict_types=1);

namespace App\Http\Requests\Couriers;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Base for courier settings changes: owner/admin only (agents can book, not configure).
 */
abstract class ManageCouriersRequest extends FormRequest
{
    public function authorize(): bool
    {
        return (bool) $this->user()?->can('manage-workspace');
    }
}
