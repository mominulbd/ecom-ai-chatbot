<?php

declare(strict_types=1);

namespace Database\Seeders\Domain;

use App\Enums\Billing\SubscriptionStatus;
use App\Enums\Channels\WaitlistStatus;
use App\Enums\WorkspaceStatus;
use App\Models\Subscription;
use App\Models\WhatsappOnboarding;
use App\Models\WhatsappWaitlistEntry;
use App\Models\Workspace;
use App\Services\Channels\WhatsAppSlots;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

/**
 * WhatsApp onboarding slots demo (admin Figma 34:142995): 8 Embedded Signups in the last 7 days and a
 * 7-merchant waitlist (paid / pilot / trial, one reservation, one suspended tenant). Idempotent.
 *
 *     php artisan db:seed --class='Database\Seeders\Domain\ZzWhatsappSlotsSeeder'
 */
class ZzWhatsappSlotsSeeder extends Seeder
{
    /** @var list<array{0: string, 1: string, 2: SubscriptionStatus|null, 3: bool, 4: bool, 5: int}> name, plan, sub status, pilot, suspended, hours waiting */
    private const array WAITLIST = [
        ['Rakib Fashion House', 'starter', SubscriptionStatus::Active, false, false, 144],
        ['Chittagong Organic Foods', 'starter', SubscriptionStatus::Active, false, false, 120],
        ['Baby Care Bazar', 'growth', SubscriptionStatus::Trialing, true, false, 96],
        ['Gadget Mart Khulna', 'growth', SubscriptionStatus::Trialing, false, false, 72],
        ['Khulna Leather Co.', 'starter', SubscriptionStatus::Active, false, false, 48],
        ['পাঞ্জাবি পয়েন্ট', 'growth', SubscriptionStatus::Active, false, true, 24],
        ['Sylhet Tea Corner', 'free', SubscriptionStatus::Free, false, false, 6],
    ];

    /** @var list<array{0: string, 1: int}> tenant, hours ago */
    private const array SIGNUPS = [
        ['Gadget Bari BD', 140], ['Glow Skincare BD', 120], ['Mirpur Mart #2', 98], ['Dhaka Jamdani House', 80],
        ['Mirpur Mart #2', 52], ['Glow Skincare BD', 30], ['Dhaka Jamdani House', 12], ['Gadget Bari BD', 3],
    ];

    public function run(): void
    {
        CurrentWorkspace::bypass(function (): void {
            if (WhatsappOnboarding::query()->exists()) {
                return;
            }

            foreach (self::SIGNUPS as $i => [$name, $hours]) {
                $ws = $this->tenant($name, 'growth', SubscriptionStatus::Active, false, false);
                WhatsappOnboarding::query()->create([
                    'workspace_id' => $ws->id,
                    'phone_number_id' => '10'.str_pad((string) ($i + 1), 13, '0', STR_PAD_LEFT),
                    'waba_id' => '20'.str_pad((string) ($i + 1), 13, '0', STR_PAD_LEFT),
                    'coexistence' => $i % 2 === 0,
                    'completed_at' => now()->subHours($hours),
                ]);
            }

            $slots = app(WhatsAppSlots::class);
            foreach (self::WAITLIST as $i => [$name, $plan, $status, $pilot, $suspended, $hours]) {
                $ws = $this->tenant($name, $plan, $status, $pilot, $suspended);
                $at = Carbon::now()->subHours($hours);
                WhatsappWaitlistEntry::query()->create([
                    'workspace_id' => $ws->id,
                    'priority' => $slots->priorityFor($ws),
                    'sort_key' => (int) $at->getPreciseTimestamp(3),
                    'status' => $i === 0 ? WaitlistStatus::Reserved : WaitlistStatus::Waiting,
                    'requested_at' => $at,
                    'reserved_at' => $i === 0 ? now() : null,
                    'reserved_until' => $i === 0 ? now()->addHours(48) : null,
                ]);
            }
        });
    }

    private function tenant(string $name, string $plan, ?SubscriptionStatus $status, bool $pilot, bool $suspended): Workspace
    {
        $slug = Str::slug($name) ?: 'tenant-'.substr(md5($name), 0, 8);
        $ws = Workspace::query()->where('name', $name)->first()
            ?? Workspace::query()->create([
                'name' => $name, 'slug' => $slug, 'timezone' => 'Asia/Dhaka', 'default_locale' => 'bn',
                'status' => $suspended ? WorkspaceStatus::Suspended : WorkspaceStatus::Active, 'plan' => $plan,
                'settings' => $pilot ? ['pilot' => true] : [],
            ]);

        if ($status !== null) {
            Subscription::query()->withoutGlobalScopes()->updateOrCreate(['workspace_id' => $ws->id], [
                'plan_key' => $plan, 'status' => $status,
                'current_period_start' => now()->subDays(5), 'current_period_end' => now()->addDays(25),
            ]);
        }

        return $ws;
    }
}
