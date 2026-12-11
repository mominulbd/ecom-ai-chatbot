<?php

declare(strict_types=1);

namespace App\Actions\Ai;

use App\Enums\ModelTier;
use App\Exceptions\DomainException;
use App\Models\Comment;
use App\Services\Ai\AiCallContext;
use App\Services\Ai\AiGateway;
use App\Services\Ai\AiUnavailable;
use App\Services\Ai\Engine\Guardrails;
use App\Services\Ai\Engine\LanguageDetector;
use App\Services\Ai\Engine\PromptBuilder;
use App\Services\Ai\Engine\ReplyVerifier;
use App\Services\Ai\Engine\ToolContext;
use App\Services\Ai\Engine\TurnState;
use App\Services\Ai\Tools\CheckStockTool;
use App\Services\Ai\Tools\SearchKnowledgeTool;
use App\Services\Ai\Tools\SearchProductsTool;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Illuminate\Support\Str;

/**
 * Drafts a public comment reply (and a private DM) for a FB/IG comment with catalog/knowledge tools. Public replies
 * never carry prices when the workspace hides them; a draft that fails the verifier is dropped.
 */
final class SuggestCommentReply
{
    public const INTENTS = ['purchase_intent', 'price_question', 'question', 'complaint', 'praise', 'spam', 'other'];

    public function __construct(private readonly AiGateway $ai, private readonly EnsureAiSettings $settings) {}

    public function handle(Comment $comment): string
    {
        try {
            $s = $this->suggest($comment);
        } catch (AiUnavailable) {
            throw DomainException::make('AI_UNAVAILABLE', __('ai.errors.unavailable'), 503);
        }

        return (string) ($s['public_reply'] ?? '');
    }

    /**
     * @return array{public_reply: string|null, private_reply: string|null, intent: string}
     */
    public function suggest(Comment $comment): array
    {
        $settings = $this->settings->handle();
        $g = Guardrails::normalize($settings->guardrails);
        $text = (string) $comment->text;
        $register = LanguageDetector::resolve($settings->reply_language ?? 'auto', [$text])['register'];
        $canary = 'cnry-'.Str::lower(Str::random(12));

        $state = new TurnState;
        $ctx = new ToolContext($settings, 'fb_comments', $state, fn (string $q): ?array => null);

        $system = PromptBuilder::system($settings, 'fb_comments', $register, $canary, false)
            ."\n\n## Comment task\nWrite public_reply (1-2 short lines for the public comment) and private_reply (a helpful DM to the commenter that may include prices from tools)."
            ."\nPost: ".PromptBuilder::escapeUntrusted((string) ($comment->post_preview ?? ''))
            ."\nintent: one of ".implode(', ', self::INTENTS).'.';

        $r = $this->ai->structured(
            "<customer_message>\n".PromptBuilder::escapeUntrusted($comment->author_name.': '.$text)."\n</customer_message>",
            fn (JsonSchema $schema): array => [
                'public_reply' => $schema->string()->required(),
                'private_reply' => $schema->string()->required(),
                'intent' => $schema->string()->enum(self::INTENTS)->required(),
            ],
            system: $system,
            tools: [new SearchProductsTool($ctx), new CheckStockTool($ctx), new SearchKnowledgeTool($ctx)],
            tier: ModelTier::Standard,
            purpose: 'comment',
            context: new AiCallContext,
        );

        $out = (array) $r->structured;
        $public = trim((string) ($out['public_reply'] ?? ''));
        $private = trim((string) ($out['private_reply'] ?? ''));

        if ($public !== '' && ! ReplyVerifier::verify($public, $state->outputs, [$text], 'fb_comments', $g['hide_prices_in_comments'], $canary)['passed']) {
            $public = '';
        }
        if ($private !== '' && ! ReplyVerifier::verify($private, $state->outputs, [$text], 'messenger', false, $canary)['passed']) {
            $private = '';
        }

        return [
            'public_reply' => $public !== '' ? $public : null,
            'private_reply' => $private !== '' ? $private : null,
            'intent' => in_array($out['intent'] ?? null, self::INTENTS, true) ? $out['intent'] : 'other',
        ];
    }
}
