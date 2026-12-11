<?php

declare(strict_types=1);

namespace App\Models;

/**
 * Versioned AI model price (micro-USD per 1M tokens). Overrides config/ai-models.php prices.
 */
class ModelPrice extends BaseModel
{
    protected function casts(): array
    {
        return [
            'input_per_mtok_usd_micros' => 'integer',
            'output_per_mtok_usd_micros' => 'integer',
            'cached_input_per_mtok_usd_micros' => 'integer',
            'per_audio_minute_usd_micros' => 'integer',
            'effective_from' => 'datetime',
            'effective_to' => 'datetime',
        ];
    }
}
