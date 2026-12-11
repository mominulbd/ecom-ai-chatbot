<?php

declare(strict_types=1);

namespace App\Services\Ai\Tools;

use Illuminate\Contracts\JsonSchema\JsonSchema;

final class RequestHumanTool extends AgentTool
{
    public function name(): string
    {
        return 'request_human';
    }

    public function description(): string
    {
        return 'Hand the conversation to a human team member. Use when the customer asks for a person, is upset, wants a refund/complaint handled, '
            .'or you cannot answer from the tools. Then tell the customer briefly that a team member will reply.';
    }

    public function schema(JsonSchema $schema): array
    {
        return [
            'reason' => $schema->string()->max(200)->required(),
            'summary' => $schema->string()->max(600),
        ];
    }

    protected function execute(array $args): array
    {
        $this->ctx->state->humanRequest = ['reason' => (string) ($args['reason'] ?? 'model_requested'), 'summary' => $args['summary'] ?? null];

        return ['ok' => true, 'instruction' => 'A human has been notified. Tell the customer briefly that a team member will reply soon.'];
    }
}
