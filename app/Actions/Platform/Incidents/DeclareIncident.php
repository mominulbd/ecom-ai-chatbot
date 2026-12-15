<?php

declare(strict_types=1);

namespace App\Actions\Platform\Incidents;

use App\Enums\ActorType;
use App\Exceptions\DomainException;
use App\Models\PlatformIncident;
use App\Models\User;
use App\Services\Platform\Incident;
use App\Support\Audit;
use Illuminate\Support\Facades\DB;

/**
 * Declare a platform incident (one active at a time). Starts the timeline and, when `show_banner`
 * is on, shows the EN + BN banner to every tenant. Audited.
 */
final class DeclareIncident
{
    /**
     * @param  array{title: string, message_en: string, message_bn: string, severity: string, show_banner?: bool}  $data
     */
    public function handle(User $actor, array $data, ?string $reason = null): PlatformIncident
    {
        $incident = DB::transaction(function () use ($actor, $data): PlatformIncident {
            DB::statement('LOCK TABLE platform_incidents IN SHARE ROW EXCLUSIVE MODE');

            if (PlatformIncident::query()->active()->exists()) {
                throw DomainException::make('INCIDENT_ALREADY_ACTIVE', __('system_health.incident_already_active'), 409);
            }

            $incident = PlatformIncident::query()->create([
                'number' => (int) PlatformIncident::query()->max('number') + 1,
                'title' => $data['title'],
                'message_en' => $data['message_en'],
                'message_bn' => $data['message_bn'],
                'severity' => $data['severity'],
                'status' => PlatformIncident::ACTIVE,
                'show_banner' => (bool) ($data['show_banner'] ?? true),
                'started_at' => now(),
                'declared_by' => $actor->getKey(),
            ]);

            $incident->updates()->create(['kind' => 'detected', 'body' => $data['message_en'], 'user_id' => $actor->getKey()]);

            if ($incident->show_banner) {
                $incident->updates()->create(['kind' => 'banner', 'body' => 'Tenant banner published (BN + EN).', 'user_id' => $actor->getKey()]);
            }

            return $incident;
        });

        Audit::record('system.incident.declared', $incident, [
            'code' => $incident->code(),
            'title' => $incident->title,
            'severity' => $incident->severity->value,
            'show_banner' => $incident->show_banner,
        ], reason: $reason, actor: ActorType::PlatformAdmin);

        Incident::flush();

        return $incident;
    }
}
