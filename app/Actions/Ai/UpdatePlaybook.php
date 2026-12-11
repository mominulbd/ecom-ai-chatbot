<?php

declare(strict_types=1);

namespace App\Actions\Ai;

use App\Models\Playbook;
use App\Models\User;
use App\Services\Ai\Engine\PlaybookConfig;
use App\Support\Audit;

/**
 * Turns a playbook on/off and/or replaces its config (validated per key by UpdatePlaybookRequest).
 */
final class UpdatePlaybook
{
    /**
     * @param  array{enabled?: bool, config?: array<string, mixed>}  $data
     */
    public function handle(Playbook $playbook, User $actor, array $data): Playbook
    {
        if (array_key_exists('config', $data)) {
            $playbook->config = PlaybookConfig::normalize($playbook->key, array_merge(PlaybookConfig::normalize($playbook->key, $playbook->config), (array) $data['config']));
        }
        if (array_key_exists('enabled', $data)) {
            $playbook->enabled = (bool) $data['enabled'];
        }
        $changed = array_keys($playbook->getDirty());
        $playbook->save();

        if ($changed !== []) {
            Audit::record('playbook.updated', $playbook, ['key' => $playbook->key->value, 'fields' => $changed, 'enabled' => $playbook->enabled]);
        }

        return $playbook;
    }
}
