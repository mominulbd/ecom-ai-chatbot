<?php

declare(strict_types=1);

namespace App\Services\Ai\Tools;

use App\Services\Ai\Engine\Guardrails;
use App\Services\Ai\Engine\OrderDraftBuilder;
use Illuminate\Contracts\JsonSchema\JsonSchema;

/**
 * Prepares a COD order draft (prices recomputed server-side). GenerateAiReply persists it via COMMERCE CreateOrder
 * (source ai, status draft) and sends a confirm-button message; nothing is ordered until the customer confirms.
 */
final class DraftOrderTool extends AgentTool
{
    public function name(): string
    {
        return 'draft_order';
    }

    public function description(): string
    {
        return 'Prepare a Cash-on-Delivery order draft once the customer wants to buy. Pass variant ids from search_products/check_stock and whatever '
            .'customer details you have (name, phone, full address, district). The server recomputes prices. The order is NOT placed: show the '
            .'summary (items, delivery charge, total) and ask the customer to confirm with the Confirm button. Ask for any missing_fields first.';
    }

    public function schema(JsonSchema $schema): array
    {
        return [
            'items' => $schema->array()->items($schema->object([
                'variant_id' => $schema->string(),
                'product_id' => $schema->string(),
                'quantity' => $schema->integer()->min(1)->max(99)->required(),
            ]))->min(1)->max(20)->required(),
            'customer' => $schema->object([
                'name' => $schema->string()->max(120),
                'phone' => $schema->string()->max(30),
                'address' => $schema->string()->max(500),
                'district' => $schema->string()->max(80),
                'area' => $schema->string()->max(120),
            ])->required(),
            'note' => $schema->string()->max(500),
        ];
    }

    protected function execute(array $args): array
    {
        $items = array_values(array_filter((array) ($args['items'] ?? []), 'is_array'));
        $result = OrderDraftBuilder::build($items, (array) ($args['customer'] ?? []), $args['note'] ?? null, Guardrails::normalize($this->ctx->settings->guardrails));

        if (! $result['ok']) {
            return ['error' => $result['error'], 'details' => $result['details'] ?? null];
        }

        $this->ctx->state->orderDraft = $result['draft'];

        return [
            'draft' => $result['draft'],
            'instruction' => $result['draft']['ready_for_confirmation']
                ? 'Show this summary and ask the customer to press Confirm. Do not say the order is placed.'
                : 'Ask the customer for the missing details (or adjust quantities for stock issues) before confirming.',
        ];
    }

    protected function summarize(array $result): string
    {
        return isset($result['draft']) ? count($result['draft']['items']).' item(s), ready='.($result['draft']['ready_for_confirmation'] ? 'true' : 'false') : parent::summarize($result);
    }
}
