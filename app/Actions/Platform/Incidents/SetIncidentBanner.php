<?php

declare(strict_types=1);

namespace App\Actions\Platform\Incidents;

use App\Enums\ActorType;
use App\Exceptions\DomainException;
use App\Models\PlatformIncident;
use App\Models\User;
use App\Services\Platform\Incident;
use App\Support\Audit;

/**
 * Show or hide the incident banner to tenants ("Show incident banner to tenants" toggle). Audited.
 */
final class SetIncidentBanner
{
    public function handle(PlatformIncident $incident, User $actor, bool $show, ?string $reason = null): PlatformIncident
    {
        if (! $incident->isActive()) {
            throw DomainException::make('INCIDENT_RESOLVED', __('system_health.incident_not_active'), 409);
        }

        if ($incident->show_banner === $show) {
            return $incident;
        }

        $incident->show_banner = $show;
        $incident->save();

        $incident->updates()->create([
            'kind' => 'banner',
            'body' => $show ? 'Tenant banner published (BN + EN).' : 'Tenant banner hidden.',
            'user_id' => $actor->getKey(),
        ]);

        Audit::record($show ? 'system.incident.banner_on' : 'system.incident.banner_off', $incident,
            ['code' => $incident->code()], reason: $reason, actor: ActorType::PlatformAdmin);

        Incident::flush();

        return $incident;
    }
}
