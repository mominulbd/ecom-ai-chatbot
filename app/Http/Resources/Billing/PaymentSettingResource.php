<?php

declare(strict_types=1);

namespace App\Http\Resources\Billing;

use App\Models\PaymentSetting;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\DB;

/**
 * The merchant's customer payment methods and advance-payment rules. Credentials are never returned, only
 * whether they are on file (`connected`).
 *
 * @mixin PaymentSetting
 */
class PaymentSettingResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $share = self::share((string) $this->workspace_id);
        $methods = [];

        foreach ($this->resolvedMethods() as $key => $values) {
            $connected = match ($key) {
                'cod' => true,
                'bkash' => $this->hasCredentials('bkash') || ! empty($values['number']),
                'nagad' => $this->hasCredentials('sslcommerz') || ! empty($values['number']),
                'rocket' => ! empty($values['number']),
                'bank' => ! empty($values['account_number']),
                default => false,
            };

            $methods[$key] = [...$values, 'connected' => $connected, 'share_percent' => $share[$key] ?? null];
        }

        return [
            /** @var array<string, array<string, mixed>> */
            'methods' => $methods,
            /** @var array{advance_mode: string, fraud_threshold_enabled: bool, fraud_threshold: int, advance_amount: string, auto_verify: bool, manual_verify_roles: list<string>, reminder_2h: bool} */
            'rules' => $this->resolvedRules(),
            'gateways' => [
                'bkash' => $this->hasCredentials('bkash'),
                'sslcommerz' => $this->hasCredentials('sslcommerz'),
            ],
        ];
    }

    /**
     * Share of the last 30 days' orders per payment method (percent).
     *
     * @return array<string, int>
     */
    public static function share(string $workspaceId): array
    {
        $rows = DB::table('orders')
            ->where('workspace_id', $workspaceId)
            ->where('created_at', '>=', now()->subDays(30))
            ->selectRaw('payment_method, count(*) as n')
            ->groupBy('payment_method')
            ->pluck('n', 'payment_method');

        $total = (int) $rows->sum();

        return $total === 0 ? [] : $rows->map(fn ($n) => (int) round($n * 100 / $total))->all();
    }
}
