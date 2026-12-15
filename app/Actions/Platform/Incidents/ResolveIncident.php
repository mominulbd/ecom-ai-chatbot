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
 * Resolve the active incident: closes the timeline and removes the tenant banner. Audited.
 */
final class ResolveIncident
{
    public function handle(PlatformIncident $incident, User $actor, ?string $note = null): PlatformIncident
    {
        if (! $incident->isActive()) {
            throw DomainException::make('INCIDENT_RESOLVED', __('system_health.incident_not_active'), 409);
        }

        $incident->forceFill([
            'status' => PlatformIncident::RESOLVED,
            'resolved_at' => now(),
            'resolved_by' => $actor->getKey(),
        ])->save();

        $incident->updates()->create([
            'kind' => 'resolved',
            'body' => filled($note) ? (string) $note : 'Incident resolved. Tenant banner removed.',
            'user_id' => $actor->getKey(),
        ]);

        Audit::record('system.incident.resolved', $incident, [
            'code' => $incident->code(),
            'duration_minutes' => (int) $incident->started_at->diffInMinutes($incident->resolved_at),
        ], reason: $note, actor: ActorType::PlatformAdmin);

        Incident::flush();

        return $incident;
    }
}
