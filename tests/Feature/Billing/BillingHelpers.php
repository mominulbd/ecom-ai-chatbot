<?php

declare(strict_types=1);

use App\Models\Coupon;
use App\Models\Plan;
use App\Models\Subscription;
use App\Models\Workspace;
use App\Services\Billing\Entitlements;
use Database\Seeders\Domain\BillingSeeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Seed the four plans (and coupon) only. */
function billing_plans(): void
{
    (new ReflectionMethod(BillingSeeder::class, 'plans'))->invoke(new BillingSeeder);
    Coupon::query()->updateOrCreate(['code' => 'EID2026'], ['percent_off' => 10, 'applies_to' => 'any', 'is_active' => true]);
}

function billing_sub(Workspace $ws): Subscription
{
    app(Entitlements::class)->flush();

    return Subscription::query()->forWorkspace($ws)->firstOrFail();
}

function billing_use(Workspace $ws, int $replies, ?string $day = null): void
{
    DB::table('usage_counters')->updateOrInsert(
        ['workspace_id' => $ws->id, 'day' => $day ?? now('Asia/Dhaka')->toDateString(), 'metric' => 'ai_replies'],
        ['id' => (string) Str::uuid7(), 'value' => $replies, 'updated_at' => now()],
    );
    app(Entitlements::class)->flush();
}

function billing_plan(string $key): Plan
{
    return Plan::query()->where('key', $key)->firstOrFail();
}
