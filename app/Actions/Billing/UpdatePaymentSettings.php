<?php

declare(strict_types=1);

namespace App\Actions\Billing;

use App\Models\PaymentSetting;
use App\Models\Workspace;
use App\Support\Audit;
use Illuminate\Support\Arr;

/** Settings → Payment methods: enable/disable methods, method details, advance-payment and verification rules. */
final class UpdatePaymentSettings
{
    /**
     * @param  array{methods?: array<string, array<string, mixed>>, rules?: array<string, mixed>, credentials?: array<string, array<string, mixed>>}  $data
     */
    public function handle(Workspace $workspace, array $data): PaymentSetting
    {
        $settings = PaymentSetting::current();
        $methods = $settings->methods ?? [];

        foreach ($data['methods'] ?? [] as $key => $values) {
            if (! array_key_exists($key, PaymentSetting::DEFAULT_METHODS)) {
                continue;
            }
            $allowed = array_keys(PaymentSetting::DEFAULT_METHODS[$key]);
            $methods[$key] = array_merge((array) ($methods[$key] ?? []), Arr::only((array) $values, $allowed));
        }

        // Card payments are Phase 2.
        $methods['card'] = ['enabled' => false];

        $settings->methods = $methods;
        $settings->rules = array_merge($settings->resolvedRules(), Arr::only($data['rules'] ?? [], array_keys(PaymentSetting::DEFAULT_RULES)));

        foreach ($data['credentials'] ?? [] as $gateway => $values) {
            if (in_array($gateway, ['bkash', 'sslcommerz'], true)) {
                $creds = $settings->credentials ?? [];
                $creds[$gateway] = array_filter((array) $values, fn ($v) => $v !== null && $v !== '');
                $settings->credentials = $creds;
            }
        }

        $settings->save();

        Audit::record('billing.payment_settings_updated', $settings, [
            'methods' => array_keys($data['methods'] ?? []),
            'rules' => array_keys($data['rules'] ?? []),
            'credentials' => array_keys($data['credentials'] ?? []),
        ]);

        return $settings;
    }
}
