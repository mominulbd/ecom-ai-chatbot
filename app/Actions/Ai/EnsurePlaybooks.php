<?php

declare(strict_types=1);

namespace App\Actions\Ai;

use App\Enums\PlaybookKey;
use App\Models\Playbook;
use App\Services\Ai\Engine\PlaybookConfig;
use Illuminate\Support\Collection;

/**
 * The workspace's L1 playbooks (welcome, comment → reply + DM), created off with default configs on first use.
 */
final class EnsurePlaybooks
{
    /**
     * @return Collection<int, Playbook> keyed in PlaybookKey order
     */
    public function handle(): Collection
    {
        return collect(PlaybookKey::cases())->map(fn (PlaybookKey $key): Playbook => Playbook::query()->firstOrCreate(
            ['key' => $key->value],
            ['enabled' => false, 'config' => PlaybookConfig::defaults($key)],
        ))->values();
    }
}
