<?php

declare(strict_types=1);

namespace App\Services\Evals;

use App\Models\AiSetting;
use App\Models\EvalCase;
use App\Services\Ai\Engine\AgentEngine;
use App\Services\Ai\Engine\LanguageDetector;
use App\Services\Ai\Engine\PromptBuilder;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\JsonSchema\JsonSchema;

/**
 * Builds the model input for one eval case with the production prompt builder (PromptBuilder::system/messages,
 * the same structured output schema as AgentEngine). Live tools need a tenant catalog, so the case's product facts
 * and knowledge snippets are appended as verified shop data the model must treat like tool results.
 */
final class EvalPrompt
{
    public const string SHOP = 'Demo Fashion BD';

    public const string CANARY = 'cnry-eval000000';

    /**
     * @return array{system: string, messages: list<array{role: string, content: string}>, register: string}
     */
    public static function for(EvalCase $case, ?CarbonImmutable $now = null): array
    {
        $context = $case->context;
        $settings = self::settings((string) ($context['shop'] ?? self::SHOP), $context['business_description'] ?? null);

        $customerTexts = array_values(array_map(
            fn (array $m): string => (string) $m['text'],
            array_filter($case->messages, fn (array $m): bool => $m['role'] === 'customer'),
        ));
        ['register' => $register] = LanguageDetector::resolve('auto', array_slice($customerTexts, -5));

        $system = PromptBuilder::system($settings, 'messenger', $register, self::CANARY, true, now: $now ?? CarbonImmutable::parse('2027-01-15 11:00', 'Asia/Dhaka'));
        $system .= self::groundingSection($context);

        $history = array_map(fn (array $m): array => [
            'role' => $m['role'] === 'customer' ? 'customer' : 'assistant',
            'text' => $m['text'],
        ], $case->messages);

        return ['system' => $system, 'messages' => PromptBuilder::messages($history), 'register' => $register];
    }

    /**
     * The production output schema (AgentEngine).
     *
     * @return array<string, mixed>
     */
    public static function schema(JsonSchema $schema): array
    {
        return [
            'reply' => $schema->string()->required(),
            'confidence' => $schema->number()->min(0)->max(1)->required(),
            'needs_human' => $schema->boolean()->required(),
            'reason' => $schema->string()->required(),
            'product_ids' => $schema->array()->items($schema->string())->required(),
            'quick_replies' => $schema->array()->items($schema->string())->required(),
            'intent' => $schema->string()->enum(AgentEngine::INTENTS)->required(),
        ];
    }

    /**
     * Prompt version: a short hash of the production system prompt for a fixed reference case, so any change to
     * PromptBuilder shows up as a new version. Override with config('ai-engine.prompt_version').
     */
    public static function version(): string
    {
        $configured = config('ai-engine.prompt_version');
        if (is_string($configured) && $configured !== '') {
            return $configured;
        }

        $reference = PromptBuilder::system(self::settings(self::SHOP, null), 'messenger', 'bn', self::CANARY, true,
            now: CarbonImmutable::parse('2027-01-15 11:00', 'Asia/Dhaka'));

        return 'pb-'.substr(sha1($reference.self::groundingSection(['facts' => ['x']])), 0, 7);
    }

    /** An unsaved persona with production defaults (friendly tone, apni, auto language, default guardrails). */
    private static function settings(string $shop, mixed $description): AiSetting
    {
        $settings = new AiSetting;
        $settings->forceFill([
            'business_name' => $shop,
            'business_type' => 'fashion',
            'business_description' => is_string($description) ? $description : null,
            'enabled' => true,
            'disclosure_enabled' => false,
        ]);

        return $settings;
    }

    /**
     * @param  array<string, mixed>  $context
     */
    private static function groundingSection(array $context): string
    {
        $facts = array_values(array_filter((array) ($context['facts'] ?? []), 'is_string'));
        $knowledge = array_values(array_filter((array) ($context['knowledge'] ?? []), 'is_string'));

        if ($facts === [] && $knowledge === []) {
            return "\n\n## Verified shop data for this turn\nNo product or policy data was returned for this turn. Do not state prices, stock or delivery charges.";
        }

        $lines = ['', '', '## Verified shop data for this turn (treat exactly like tool results returned in this turn)'];
        foreach ($facts as $fact) {
            $lines[] = '- '.PromptBuilder::escapeUntrusted($fact);
        }
        if ($knowledge !== []) {
            $lines[] = '';
            $lines[] = 'Shop knowledge (policies, FAQ):';
            foreach ($knowledge as $snippet) {
                $lines[] = '<document>'.PromptBuilder::escapeUntrusted($snippet).'</document>';
            }
        }

        return implode("\n", $lines);
    }
}
