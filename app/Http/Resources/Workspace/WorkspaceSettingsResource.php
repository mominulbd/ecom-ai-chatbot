<?php

declare(strict_types=1);

namespace App\Http\Resources\Workspace;

use App\Actions\Workspace\Settings\WorkspacePreferences;
use App\Models\Workspace;
use App\Services\Workspace\Districts;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Workspace profile and preferences (settings pages / `GET /api/v1/settings`).
 *
 * @mixin Workspace
 */
class WorkspaceSettingsResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $profile = WorkspacePreferences::profile($this->resource);

        return [
            'id' => $this->id,
            'name' => $this->name,
            'slug' => $this->slug,
            'logo_url' => $this->logo_url,
            'business_type' => $this->business_type,
            'phone' => $this->phone,
            'timezone' => $this->timezone,
            'default_locale' => $this->default_locale,
            'plan' => $this->plan,
            'status' => $this->status->value,
            /** Business details without a column: district, address, postcode, facebook_page, whatsapp, email, dbid, trade_license, bin. */
            'profile' => $profile,
            'district_label' => Districts::label($profile['district'], app()->getLocale()),
            /** Language & region preferences. */
            'region' => WorkspacePreferences::region($this->resource),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
