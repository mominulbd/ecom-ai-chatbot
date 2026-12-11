<?php

declare(strict_types=1);

namespace App\Actions\Couriers;

use App\Enums\Couriers\CourierAccountStatus;
use App\Enums\Couriers\CourierCode;
use App\Exceptions\DomainException;
use App\Models\CourierAccount;
use App\Models\User;
use App\Models\Workspace;
use App\Support\Audit;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;

/**
 * Connect (or reconnect) a courier: stores encrypted credentials, runs the connection test and keeps
 * the account only when the test passes. Returns the account plus the plain webhook secret (shown once).
 */
final class ConnectCourier
{
    /** Credential fields per courier (everything else in $data is ignored). */
    public const array CREDENTIALS = [
        'steadfast' => ['api_key', 'secret_key'],
        'pathao' => ['client_id', 'client_secret', 'username', 'password'],
        'redx' => ['access_token'],
        'carrybee' => ['client_id', 'client_secret', 'client_context'],
        'paperfly' => ['username', 'password', 'api_key'],
        'bdcourier' => ['api_key'],
        'own_rider' => [],
    ];

    /** Which credential the "API key …" hint is built from. */
    private const array HINT_FROM = [
        'steadfast' => 'api_key', 'pathao' => 'client_id', 'redx' => 'access_token', 'carrybee' => 'client_id',
        'paperfly' => 'username', 'bdcourier' => 'api_key',
    ];

    public function __construct(private TestCourierConnection $test) {}

    /**
     * @param  array<string, mixed>  $data  credentials + store_id, usage_label, is_default, is_backup, zones, cod_sync
     * @return array{account: CourierAccount, webhook_secret: string|null}
     */
    public function handle(Workspace $workspace, ?User $actor, CourierCode $courier, array $data): array
    {
        /** @var CourierAccount|null $existing */
        $existing = CourierAccount::query()->where('courier', $courier->value)->first();
        $fields = self::CREDENTIALS[$courier->value] ?? [];
        $given = array_filter(Arr::only($data, $fields), fn ($v) => filled($v));
        $credentials = array_merge($existing->credentials ?? [], $given);
        foreach ($fields as $f) {
            if ($courier !== CourierCode::CarryBee || $f !== 'client_context') {
                if (blank($credentials[$f] ?? null)) {
                    throw DomainException::make('VALIDATION_FAILED', __('couriers.errors.missing_credentials'), 422, [$f => [__('validation.required', ['attribute' => $f])]]);
                }
            }
        }

        return DB::transaction(function () use ($actor, $courier, $data, $existing, $credentials) {
            $account = $existing ?? new CourierAccount(['courier' => $courier]);
            $secret = null;
            if (! $account->webhook_token_hash && $courier !== CourierCode::BdCourier) {
                $secret = $account->rotateWebhookSecret();
                $credentials['webhook_secret'] = $secret;
            }
            $settings = $account->settings ?? [];
            foreach (['zones', 'cod_sync', 'delivery_type'] as $k) {
                if (array_key_exists($k, $data)) {
                    $settings[$k] = $data[$k];
                }
            }
            $account->fill(array_filter([
                'credentials' => $credentials,
                'key_hint' => CourierAccount::hint($credentials[self::HINT_FROM[$courier->value] ?? ''] ?? null),
                'store_id' => $data['store_id'] ?? $account->store_id,
                'store_name' => $data['store_name'] ?? $account->store_name,
                'usage_label' => $data['usage_label'] ?? $account->usage_label,
                'settings' => $settings,
                'connected_by' => $actor->id ?? $account->connected_by,
            ], fn ($v) => $v !== null));
            if (array_key_exists('is_backup', $data)) {
                $account->is_backup = (bool) $data['is_backup'];
            }
            // Fresh credentials invalidate stored OAuth tokens.
            if ($courier === CourierCode::Pathao) {
                $account->access_token = null;
                $account->refresh_token = null;
                $account->token_expires_at = null;
            }
            $account->status ??= CourierAccountStatus::Connected;
            $account->save();

            $this->test->handle($account);
            if (! $account->last_test_ok) {
                throw DomainException::make('COURIER_TEST_FAILED', __('couriers.errors.test_failed', ['courier' => $courier->label(), 'error' => $account->last_test_error]), 422);
            }

            $isFirst = CourierAccount::query()->where('courier', '!=', CourierCode::BdCourier->value)->where('id', '!=', $account->id)->doesntExist();
            if ($courier->isDelivery() && (($data['is_default'] ?? false) || $isFirst)) {
                (new SetDefaultCourier)->handle($account);
            }

            Audit::record($existing ? 'courier.reconnected' : 'courier.connected', $account, ['courier' => $courier->value]);

            return ['account' => $account->refresh(), 'webhook_secret' => $secret];
        });
    }
}
