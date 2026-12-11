<?php

declare(strict_types=1);

namespace App\Http\Resources\Billing;

use App\Models\Workspace;
use App\Services\Billing\Entitlements;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Plan, pass, usage meters and entitlements for the current workspace (billing overview / mobile app).
 *
 * @mixin Workspace
 */
class BillingSummaryResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        /** @var Workspace $workspace */
        $workspace = $this->resource;
        $e = app(Entitlements::class);
        $sub = $e->subscription($workspace);
        $plan = $e->plan($workspace);
        $snapshot = $e->snapshot($workspace);

        return [
            'subscription' => SubscriptionResource::make($sub)->resolve($request),
            'plan' => $plan->exists ? PlanResource::make($plan)->resolve($request) : null,
            'ai_active' => $snapshot['ai_active'],
            'ai_replies_remaining' => $snapshot['ai_replies_remaining'],
            'plan_replies_left' => $snapshot['plan_replies_left'],
            'credits' => $snapshot['credits'],
            'usage_percent' => $snapshot['usage_percent'],
            /** @var array<string, array{used: int, limit: int|null}> */
            'usage' => $snapshot['usage'],
            'voice_notes' => $snapshot['voice_notes'],
            /** @var array<string, bool> */
            'entitlements' => [
                'ai_reply' => $e->can($workspace, 'ai_reply'),
                'add_seat' => $e->can($workspace, 'add_seat'),
                'create_product' => $e->can($workspace, 'create_product'),
                'add_knowledge' => $e->can($workspace, 'add_knowledge'),
                'connect_messenger' => $e->can($workspace, 'connect_channel:messenger'),
                'connect_instagram' => $e->can($workspace, 'connect_channel:instagram'),
                'connect_whatsapp' => $e->can($workspace, 'connect_channel:whatsapp'),
                'risk_score' => $e->can($workspace, 'risk_score'),
                'pathao_redx' => $e->can($workspace, 'pathao_redx'),
                'steadfast' => $e->can($workspace, 'steadfast'),
                'csv_export' => $e->can($workspace, 'csv_export'),
            ],
        ];
    }
}
