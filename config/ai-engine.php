<?php

declare(strict_types=1);

/*
|--------------------------------------------------------------------------
| AI reply engine (owned by the ai feature)
|--------------------------------------------------------------------------
|
| Behaviour knobs for App\Jobs\Ai\GenerateAiReply, the knowledge pipeline and usage reporting.
| The provider/model selection itself lives in config/ai-models.php (AiGateway).
|
*/

return [

    // Wait this long after a customer message before answering, so a burst of messages gets one reply.
    'debounce_seconds' => (int) env('AI_REPLY_DEBOUNCE_SECONDS', 3),

    // Messages of history sent to the model.
    'history_messages' => (int) env('AI_HISTORY_MESSAGES', 16),

    // Hard cap on the characters of one reply (Messenger allows 2000).
    'max_reply_chars' => 1800,

    // Conversion rate used to show AI cost in BDT (usage summary, admin AI-cost page).
    'usd_to_bdt' => (float) env('AI_USD_TO_BDT', 122.0),

    // Human-readable prompt version for eval runs (e.g. "v38"). Empty = automatic pb-<hash> of PromptBuilder.
    'prompt_version' => env('AI_PROMPT_VERSION'),

    // Knowledge base documents.
    'knowledge' => [
        'disk' => env('AI_KNOWLEDGE_DISK', env('FILESYSTEM_DISK', 'local')),
        'max_upload_kb' => (int) env('AI_KNOWLEDGE_MAX_UPLOAD_KB', 20 * 1024),
        // Chunk size in characters (about 300-500 tokens for Bangla/English mixes) and overlap.
        'chunk_chars' => 1400,
        'chunk_overlap' => 180,
        'max_chunks' => 400,
        'embed_batch' => 64,
    ],
];
