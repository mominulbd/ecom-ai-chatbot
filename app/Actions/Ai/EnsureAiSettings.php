<?php

declare(strict_types=1);

namespace App\Actions\Ai;

use App\Models\AiSetting;
use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;

/**
 * Returns the workspace's ai_settings row, creating it with sensible Bangla defaults on first use.
 */
final class EnsureAiSettings
{
    public function handle(?Workspace $workspace = null): AiSetting
    {
        $workspace ??= CurrentWorkspace::get();

        $settings = CurrentWorkspace::runAs($workspace, fn (): AiSetting => AiSetting::query()->firstOrCreate([], [
            'enabled' => true,
            'business_name' => $workspace->name,
            'assistant_name' => null,
            'disclosure_text' => self::defaultDisclosure($workspace->name),
            'disclosure_enabled' => true,
            'guardrails' => [],
            'working_hours' => [],
            'rules' => [],
        ]));
        // Get-or-create: never let a lazily created row turn a GET into "201 Created".
        $settings->wasRecentlyCreated = false;

        return $settings;
    }

    public static function defaultDisclosure(string $business): string
    {
        return "আমি {$business}-এর AI সহকারী। যেকোনো সময় 'agent' লিখে আমাদের টিমের সাথে কথা বলতে পারেন।";
    }
}
