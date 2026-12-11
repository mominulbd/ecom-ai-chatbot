<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Couriers;

use App\Actions\Couriers\CheckCustomerRisk;
use App\Http\Controllers\Controller;
use App\Http\Requests\Couriers\RiskCheckRequest;
use App\Http\Resources\Couriers\RiskCheckResource;
use App\Models\Contact;
use App\Models\CourierSetting;
use App\Models\CustomerRiskCheck;
use App\Support\Phone;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

/**
 * Customer courier-history risk (BDCourier fraud check).
 *
 * @tags Couriers
 */
class RiskController extends Controller
{
    /**
     * Check a customer.
     *
     * By `contact_id` or `phone`. Cached per phone for 24 h; `refresh: true` re-checks (uses quota).
     * Tiers: `safe` (80%+, auto-book), `caution` (50–79%, team call), `risky` (20–49%, advance delivery charge),
     * `hold` (<20% or 3+ returns with you, owner review), `new` (no history). 424 RISK_PROVIDER_NOT_CONNECTED,
     * 429 RISK_QUOTA_EXCEEDED, 503 RISK_PROVIDER_UNAVAILABLE.
     */
    public function check(RiskCheckRequest $request, CheckCustomerRisk $check): JsonResponse
    {
        $subject = $request->validated('contact_id')
            ? Contact::query()->whereKey($request->validated('contact_id'))->firstOrFail()
            : (string) $request->validated('phone');

        return RiskCheckResource::make($check->handle($subject, (bool) $request->validated('refresh', false)))
            ->additional(['meta' => $this->meta()])
            ->response()->setStatusCode(200);
    }

    /**
     * Cached risk for a contact.
     *
     * No quota used: `data` is null when the contact was never checked or has no phone.
     *
     * @return array{data: mixed, meta: array<string, bool>}
     */
    public function contact(Contact $contact): array
    {
        Gate::authorize('access-workspace');
        $phone = $contact->phone ? Phone::normalizeBd($contact->phone) : null;
        $row = $phone ? CustomerRiskCheck::query()->where('phone', $phone)->first() : null;

        return ['data' => $row ? RiskCheckResource::make($row)->resolve() : null, 'meta' => $this->meta() + ['has_phone' => $phone !== null]];
    }

    /**
     * Cached risk for a phone number.
     *
     * @return array{data: mixed, meta: array<string, bool>}
     */
    public function phone(Request $request): array
    {
        Gate::authorize('access-workspace');
        $phone = Phone::normalizeBd((string) $request->query('phone'));
        $row = $phone ? CustomerRiskCheck::query()->where('phone', $phone)->first() : null;

        return ['data' => $row ? RiskCheckResource::make($row)->resolve() : null, 'meta' => $this->meta() + ['has_phone' => $phone !== null]];
    }

    /**
     * @return array{enabled: bool, show_badge: bool}
     */
    private function meta(): array
    {
        $s = CourierSetting::current();

        return ['enabled' => (bool) $s->risk_check_enabled, 'show_badge' => (bool) $s->show_risk_badge];
    }
}
