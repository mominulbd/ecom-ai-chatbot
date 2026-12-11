<?php

declare(strict_types=1);

/*
|--------------------------------------------------------------------------
| AI models used by App\Services\Ai\AiGateway
|--------------------------------------------------------------------------
|
| Provider keys live in config/ai.php (OPENAI_API_KEY, ANTHROPIC_API_KEY, GEMINI_API_KEY, XAI_API_KEY);
| a provider without a key is skipped. Order: the workspace's ai_settings.provider first, then `order`.
|
| Tiers map to models per provider. Defaults follow the current model ids in laravel/ai (v1.6) and the
| Anthropic model list; override any of them with AI_MODEL_<PROVIDER>_<TIER>, e.g. AI_MODEL_OPENAI_SMALL.
|
*/

$csv = static fn (string $value): array => array_values(array_filter(array_map('trim', explode(',', $value))));

return [

    'order' => $csv((string) env('AI_PROVIDER_ORDER', 'openai,anthropic,gemini,xai')),

    'timeout' => (int) env('AI_TIMEOUT', 60),

    'providers' => [
        'openai' => [
            'tiers' => [
                'small' => env('AI_MODEL_OPENAI_SMALL', 'gpt-6-luna'),
                'standard' => env('AI_MODEL_OPENAI_STANDARD', 'gpt-6.2-sol'),
                'pro' => env('AI_MODEL_OPENAI_PRO', 'gpt-6.2-astra'),
            ],
            'embedding' => env('AI_EMBEDDING_MODEL_OPENAI', 'text-embedding-3-small'),
            'transcription' => env('AI_TRANSCRIPTION_MODEL_OPENAI', 'gpt-transcribe'),
        ],
        'anthropic' => [
            'tiers' => [
                'small' => env('AI_MODEL_ANTHROPIC_SMALL', 'claude-haiku-5-5'),
                'standard' => env('AI_MODEL_ANTHROPIC_STANDARD', 'claude-sonnet-5-5'),
                'pro' => env('AI_MODEL_ANTHROPIC_PRO', 'claude-opus-5-5'),
            ],
            'embedding' => null,
            'transcription' => null,
        ],
        'gemini' => [
            'tiers' => [
                'small' => env('AI_MODEL_GEMINI_SMALL', 'gemini-3.1-flash-lite'),
                'standard' => env('AI_MODEL_GEMINI_STANDARD', 'gemini-4-hydrogen'),
                'pro' => env('AI_MODEL_GEMINI_PRO', 'gemini-4-carbon'),
            ],
            'embedding' => env('AI_EMBEDDING_MODEL_GEMINI', 'gemini-embedding-2'),
            'transcription' => env('AI_TRANSCRIPTION_MODEL_GEMINI', 'gemini-3.5-transcribe'),
        ],
        'xai' => [
            'tiers' => [
                'small' => env('AI_MODEL_XAI_SMALL', 'grok-4.20-non-reasoning'),
                'standard' => env('AI_MODEL_XAI_STANDARD', 'grok-4.7'),
                'pro' => env('AI_MODEL_XAI_PRO', 'grok-4.7'),
            ],
            'embedding' => null,
            'transcription' => null,
        ],
    ],

    // Vectors are stored as vector(1536); changing the model/provider requires re-embedding.
    'embeddings' => [
        'dimensions' => 1536,
        'order' => $csv((string) env('AI_EMBEDDING_PROVIDER', 'openai').',gemini'),
    ],

    'transcription' => [
        'order' => $csv((string) env('AI_TRANSCRIPTION_PROVIDER', 'openai').',gemini'),
    ],

    /*
    | Price table for cost estimates: micro-USD (1 USD = 1,000,000) per 1M tokens, or per audio minute.
    | Rows in the `model_prices` table override these. Anthropic prices are list prices; the others are
    | estimates to refine from the providers' price pages (or add `model_prices` rows).
    */
    'prices' => [
        // Anthropic
        'claude-haiku-5-5' => ['input' => 100_000, 'output' => 500_000, 'cached_input' => 10_000],
        'claude-sonnet-5-5' => ['input' => 2_000_000, 'output' => 10_000_000, 'cached_input' => 100_000],
        'claude-opus-5-5' => ['input' => 4_000_000, 'output' => 20_000_000, 'cached_input' => 200_000],
        // OpenAI (estimates)
        'gpt-6-luna' => ['input' => 250_000, 'output' => 2_000_000, 'cached_input' => 25_000],
        'gpt-6.2-sol' => ['input' => 1_250_000, 'output' => 10_000_000, 'cached_input' => 125_000],
        'gpt-6.2-astra' => ['input' => 5_000_000, 'output' => 30_000_000, 'cached_input' => 500_000],
        'text-embedding-3-small' => ['input' => 20_000, 'output' => 0],
        'gpt-transcribe' => ['input' => 0, 'output' => 0, 'audio_minute' => 6_000],
        // Gemini (estimates)
        'gemini-3.1-flash-lite' => ['input' => 100_000, 'output' => 400_000],
        'gemini-4-hydrogen' => ['input' => 500_000, 'output' => 3_000_000],
        'gemini-4-carbon' => ['input' => 2_000_000, 'output' => 12_000_000],
        'gemini-embedding-2' => ['input' => 150_000, 'output' => 0],
        'gemini-3.5-transcribe' => ['input' => 0, 'output' => 0, 'audio_minute' => 3_000],
        // xAI (estimates)
        'grok-4.20-non-reasoning' => ['input' => 200_000, 'output' => 500_000],
        'grok-4.7' => ['input' => 3_000_000, 'output' => 15_000_000],
    ],

];
