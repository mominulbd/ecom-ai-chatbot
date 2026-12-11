<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Settings;

use App\Enums\ChannelStatus;
use App\Models\AiSetting;
use App\Models\Channel;
use App\Models\KnowledgeItem;
use App\Models\Membership;
use App\Models\Product;
use App\Models\Workspace;
use Illuminate\Support\Facades\Route;

/**
 * Settings home (Figma 87:8142): setup completeness (checks + to-dos) and per-category status.
 * Read-only queries against other domains' tables, scoped to the current workspace.
 */
final class GetSettingsOverview
{
    /**
     * @return array{completeness: array{percent: int, done: int, total: int, checks: list<array{key: string, done: bool, href: string|null}>}, stats: array<string, int|string|null>, links: array<string, string|null>}
     */
    public function handle(Workspace $workspace): array
    {
        $profile = WorkspacePreferences::profile($workspace);
        $region = WorkspacePreferences::region($workspace);

        $channels = Channel::query()->count();
        $brokenChannels = Channel::query()->whereIn('status', [ChannelStatus::NeedsReauth, ChannelStatus::Error])->count();
        $products = Product::query()->count();
        $knowledge = KnowledgeItem::query()->count();
        $members = Membership::query()->where('workspace_id', $workspace->id)->count();
        $hasPersona = AiSetting::query()->exists();

        $links = [
            'channels' => $this->route('channels.index'),
            'ai_persona' => $this->route('ai.persona.edit') ?? $this->route('ai.persona'),
            'products' => $this->route('commerce.products.index'),
            'knowledge' => $this->route('ai.knowledge.index'),
            'team' => $this->route('workspace.team.index') ?? $this->route('team.index'),
            'billing' => $this->route('billing.index'),
            'business' => route('workspace.settings.business.edit'),
        ];

        $checks = [
            ['key' => 'business_name', 'done' => filled($workspace->name), 'href' => $links['business']],
            ['key' => 'logo', 'done' => filled($workspace->logo_url), 'href' => $links['business']],
            ['key' => 'business_type', 'done' => filled($workspace->business_type), 'href' => $links['business']],
            ['key' => 'phone', 'done' => filled($workspace->phone), 'href' => $links['business']],
            ['key' => 'address', 'done' => filled($profile['address']) && filled($profile['district']), 'href' => $links['business']],
            ['key' => 'channels', 'done' => $channels > 0 && $brokenChannels === 0, 'href' => $links['channels']],
            ['key' => 'ai_persona', 'done' => $hasPersona, 'href' => $links['ai_persona']],
            ['key' => 'products', 'done' => $products > 0, 'href' => $links['products']],
            ['key' => 'knowledge', 'done' => $knowledge > 0, 'href' => $links['knowledge']],
            ['key' => 'team', 'done' => $members > 1, 'href' => $links['team']],
            ['key' => 'region', 'done' => isset($workspace->settings['region']), 'href' => route('workspace.settings.region.edit')],
        ];

        $done = count(array_filter($checks, fn (array $c): bool => $c['done']));

        return [
            'completeness' => [
                'percent' => (int) round($done / count($checks) * 100),
                'done' => $done,
                'total' => count($checks),
                'checks' => $checks,
            ],
            'stats' => [
                'channels' => $channels,
                'broken_channels' => $brokenChannels,
                'members' => $members,
                'products' => $products,
                'knowledge' => $knowledge,
                'district' => $profile['district'],
                'ui_locale' => $workspace->default_locale,
                'timezone' => $workspace->timezone,
                'digits' => $region['digits'],
            ],
            'links' => $links,
        ];
    }

    private function route(string $name): ?string
    {
        try {
            return Route::has($name) ? route($name) : null;
        } catch (\Throwable) {
            return null; // route needs parameters
        }
    }
}
