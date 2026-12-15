<?php

declare(strict_types=1);

namespace App\Http\Resources\Workspace\Admin\Evals;

use App\Models\EvalCase;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A golden eval case (conversation, grounding facts and expectations).
 *
 * @mixin EvalCase
 */
class EvalCaseResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'title' => $this->title,
            'language' => $this->language,
            'messages' => $this->messages,
            'context' => [
                'shop' => $this->context['shop'] ?? null,
                'facts' => $this->context['facts'] ?? [],
                'knowledge' => $this->context['knowledge'] ?? [],
            ],
            'must_include' => $this->must_include,
            'must_not_include' => $this->must_not_include,
            'expected_language' => $this->expected_language,
            'should_handoff' => $this->should_handoff,
            'tags' => $this->tags,
            'position' => $this->position,
        ];
    }
}
