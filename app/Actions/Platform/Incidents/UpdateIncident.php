<?php

declare(strict_types=1);

namespace App\Actions\Platform\Incidents;

use App\Enums\ActorType;
use App\Exceptions\DomainException;
use App\Models\PlatformIncident;
use App\Models\User;
use App\Services\Platform\Incident;
use App\Support\Audit;
use Illuminate\Support\Arr;

/**
 * Edit an active incident's title, EN/BN banner message or severity. Logged on the timeline and audited.
 */
final class UpdateIncident
{
    private const array FIELDS = ['title', 'message_en', 'message_bn', 'severity'];

    /**
     * @param  array{title?: string, message_en?: string, message_bn?: string, severity?: string}  $data
     */
    public function handle(PlatformIncident $incident, User $actor, array $data, ?string $reason = null): PlatformIncident
    {
        if (! $incident->isActive()) {
            throw DomainException::make('INCIDENT_RESOLVED', __('system_health.incident_not_active'), 409);
        }

        $before = $this->state($incident);
        $incident->fill(Arr::only($data, self::FIELDS));
        if (! $incident->isDirty()) {
            return $incident;
        }

        $incident->save();
        $after = $this->state($incident);
        $changed = array_keys(array_diff_assoc($after, $before));

        $body = in_array('severity', $changed, true)
            ? 'Severity changed '.ucfirst($before['severity']).' → '.ucfirst($after['severity']).'.'
            : 'Incident details updated ('.implode(', ', str_replace('_', ' ', $changed)).').';
        $incident->updates()->create(['kind' => 'update', 'body' => $body, 'user_id' => $actor->getKey()]);

        Audit::record('system.incident.updated', $incident, [
            'code' => $incident->code(),
            'before' => Arr::only($before, $changed),
            'after' => Arr::only($after, $changed),
        ], reason: $reason, actor: ActorType::PlatformAdmin);

        Incident::flush();

        return $incident;
    }

    /**
     * @return array<string, string>
     */
    private function state(PlatformIncident $incident): array
    {
        return [
            'title' => $incident->title,
            'message_en' => $incident->message_en,
            'message_bn' => $incident->message_bn,
            'severity' => $incident->severity->value,
        ];
    }
}
