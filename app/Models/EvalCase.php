<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One golden conversation with the behaviour we expect from the AI.
 *
 * @property string $id
 * @property string $eval_set_id
 * @property string $title
 * @property string $language
 * @property list<array{role: string, text: string}> $messages
 * @property array{shop?: string, business_description?: string, facts?: list<string>, knowledge?: list<string>} $context
 * @property list<string> $must_include
 * @property list<string> $must_not_include
 * @property string|null $expected_language
 * @property bool|null $should_handoff
 * @property list<string> $tags
 * @property int $position
 */
class EvalCase extends BaseModel
{
    protected function casts(): array
    {
        return [
            'messages' => 'array',
            'context' => 'array',
            'must_include' => 'array',
            'must_not_include' => 'array',
            'should_handoff' => 'boolean',
            'tags' => 'array',
            'position' => 'integer',
        ];
    }

    /**
     * @return BelongsTo<EvalSet, $this>
     */
    public function set(): BelongsTo
    {
        return $this->belongsTo(EvalSet::class, 'eval_set_id');
    }

    /** The latest customer message (what the model answers). */
    public function lastCustomerText(): string
    {
        $customer = array_values(array_filter($this->messages, fn (array $m): bool => $m['role'] === 'customer'));

        return (string) (end($customer)['text'] ?? '');
    }

    /**
     * Portable JSON shape used by import/export.
     *
     * @return array<string, mixed>
     */
    public function toExport(): array
    {
        return [
            'title' => $this->title,
            'language' => $this->language,
            'messages' => $this->messages,
            'context' => (object) $this->context,
            'must_include' => $this->must_include,
            'must_not_include' => $this->must_not_include,
            'expected_language' => $this->expected_language,
            'should_handoff' => $this->should_handoff,
            'tags' => $this->tags,
        ];
    }
}
