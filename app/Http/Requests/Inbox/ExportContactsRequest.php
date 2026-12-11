<?php

declare(strict_types=1);

namespace App\Http\Requests\Inbox;

/**
 * CSV export holds customer PII: owner/admin only.
 */
class ExportContactsRequest extends ListContactsRequest
{
    public function authorize(): bool
    {
        return parent::authorize() && $this->isManager();
    }
}
