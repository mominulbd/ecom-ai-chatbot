<?php

declare(strict_types=1);

namespace App\Http\Resources\Ai;

use App\Models\Playbook;
use App\Models\PlaybookRun;
use App\Services\Ai\Engine\PlaybookConfig;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * An L1 playbook (key welcome | comment_reply_dm) with its config and 7-day run stats.
 *
 * @mixin Playbook
 */
class PlaybookResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $last = PlaybookRun::query()->where('playbook_key', $this->key->value)->latest('created_at')->first(['created_at']);
        $runs = PlaybookRun::query()->where('playbook_key', $this->key->value)->where('created_at', '>=', now()->subDays(7));

        return [
            'id' => (string) $this->id,
            'key' => $this->key->value,
            'enabled' => (bool) $this->enabled,
            'config' => PlaybookConfig::normalize($this->key, $this->config),
            'stats' => [
                'runs_7d' => (clone $runs)->count(),
                'done_7d' => (clone $runs)->where('status', 'done')->count(),
                'failed_7d' => (clone $runs)->where('status', 'failed')->count(),
                'last_run_at' => $last?->created_at?->toIso8601String(),
            ],
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
