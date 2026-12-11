<?php

declare(strict_types=1);

namespace App\Services\Ai\Tools;

use App\Services\Ai\Engine\BdDistricts;
use App\Services\Ai\Engine\DeliveryQuoter;
use Illuminate\Contracts\JsonSchema\JsonSchema;

final class DeliveryChargeTool extends AgentTool
{
    public function name(): string
    {
        return 'get_delivery_charge';
    }

    public function description(): string
    {
        return 'Delivery charge and time for a location (district or Dhaka area, any script). If the location is unknown, returns the inside/outside Dhaka options.';
    }

    public function schema(JsonSchema $schema): array
    {
        return ['location' => $schema->string()->max(200)->required()];
    }

    protected function execute(array $args): array
    {
        $district = BdDistricts::resolve((string) ($args['location'] ?? ''));

        return [...DeliveryQuoter::quote($district), 'payment_method' => 'Cash on delivery'];
    }

    protected function summarize(array $result): string
    {
        return isset($result['quote']['zone']['name']) ? 'zone: '.$result['quote']['zone']['name'] : 'district unknown; returned options';
    }
}
