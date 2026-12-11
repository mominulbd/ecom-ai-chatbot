<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\AiProvider;
use App\Enums\AiTone;
use App\Enums\Honorific;
use App\Enums\ModelTier;
use App\Enums\ReplyLanguage;
use App\Models\Concerns\BelongsToWorkspace;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Per-workspace AI persona, guardrails and provider/model tier (one row per workspace).
 */
class AiSetting extends BaseModel
{
    use BelongsToWorkspace;

    /** @var array<string, mixed> */
    protected $attributes = [
        'model_tier' => 'standard',
        'tone' => 'friendly',
        'honorific' => 'apni',
        'reply_language' => 'auto',
        'guardrails' => '{}',
        'channels' => '{"messenger":true,"instagram":true,"whatsapp":true}',
        'rules' => '[]',
        'working_hours' => '{}',
    ];

    protected function casts(): array
    {
        return [
            'enabled' => 'boolean',
            'provider' => AiProvider::class,
            'model_tier' => ModelTier::class,
            'tone' => AiTone::class,
            'honorific' => Honorific::class,
            'reply_language' => ReplyLanguage::class,
            'guardrails' => 'array',
            'voice_notes_enabled' => 'boolean',
            'channels' => 'array',
            'comments_enabled' => 'boolean',
            'disclosure_enabled' => 'boolean',
            'rules' => 'array',
            'working_hours' => 'array',
        ];
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function updatedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }
}
