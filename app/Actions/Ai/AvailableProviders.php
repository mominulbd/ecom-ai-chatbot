<?php

declare(strict_types=1);

namespace App\Actions\Ai;

use App\Enums\AiProvider;
use App\Enums\ModelTier;
use App\Services\Ai\AiGateway;

/**
 * The AI providers for the settings picker: which have an API key on this platform, their tier models, and the
 * platform default (the first configured provider in AI_PROVIDER_ORDER).
 */
final class AvailableProviders
{
    public const LABELS = [
        'openai' => 'OpenAI',
        'anthropic' => 'Anthropic Claude',
        'gemini' => 'Google Gemini',
        'xai' => 'xAI Grok',
    ];

    public function __construct(private readonly AiGateway $ai) {}

    /**
     * @return array{providers: list<array{value: string, label: string, configured: bool, is_default: bool, models: array<string, string>}>, default: string|null, order: list<string>}
     */
    public function handle(): array
    {
        $order = array_values(array_filter((array) config('ai-models.order', []), fn ($p): bool => AiProvider::tryFrom((string) $p) !== null));
        $configured = fn (AiProvider $p): bool => filled(config("ai.providers.{$p->value}.key"));
        $default = null;
        foreach ($order as $name) {
            if ($configured(AiProvider::from($name))) {
                $default = $name;
                break;
            }
        }

        $providers = [];
        foreach (AiProvider::cases() as $p) {
            $models = [];
            foreach (ModelTier::cases() as $tier) {
                $models[$tier->value] = $this->ai->modelFor($p, $tier);
            }
            $providers[] = [
                'value' => $p->value,
                'label' => self::LABELS[$p->value],
                'configured' => $configured($p),
                'is_default' => $default === $p->value,
                'models' => $models,
            ];
        }

        return ['providers' => $providers, 'default' => $default, 'order' => $order];
    }

    /**
     * @return list<string>
     */
    public function configured(): array
    {
        return array_values(array_map(fn (array $p): string => $p['value'], array_filter($this->handle()['providers'], fn (array $p): bool => $p['configured'])));
    }
}
