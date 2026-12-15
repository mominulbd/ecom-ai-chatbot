<?php

declare(strict_types=1);

namespace App\Actions\Platform\Incidents;

use App\Enums\ActorType;
use App\Exceptions\DomainException;
use App\Models\PlatformIncident;
use App\Models\PlatformIncidentUpdate;
use App\Models\User;
use App\Support\Audit;

/**
 * Append a status update to an active incident's timeline. Audited.
 */
final class PostIncidentUpdate
{
    public function handle(PlatformIncident $incident, User $actor, string $body): PlatformIncidentUpdate
    {
        if (! $incident->isActive()) {
            throw DomainException::make('INCIDENT_RESOLVED', __('system_health.incident_not_active'), 409);
        }

        $update = $incident->updates()->create(['kind' => 'update', 'body' => $body, 'user_id' => $actor->getKey()]);
        $incident->touch();

        Audit::record('system.incident.update_posted', $incident, ['code' => $incident->code(), 'body' => $body],
            actor: ActorType::PlatformAdmin);

        return $update;
    }
}
