<?php

declare(strict_types=1);

namespace App\Services\Channels;

use App\Enums\ActorType;
use App\Enums\Billing\SubscriptionStatus;
use App\Enums\Channels\WaitlistPriority;
use App\Enums\Channels\WaitlistStatus;
use App\Models\Channel;
use App\Models\Subscription;
use App\Models\User;
use App\Models\WhatsappOnboarding;
use App\Models\WhatsappWaitlistEntry;
use App\Models\Workspace;
use App\Support\Audit;
use App\Support\Platform\PlatformSetting;
use App\Support\Tenancy\CurrentWorkspace;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Collection as EloquentCollection;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * WhatsApp onboarding slots (admin console §6.3 #11). Meta lets a Tech Provider onboard 10 new WhatsApp
 * business customers per rolling 7 days (200 after Access Verification). The cap is a platform setting.
 *
 *  used()        Embedded Signups completed in the last 7 days
 *  reserved()    active admin reservations (time-boxed, they hold a slot)
 *  free()        cap - used - reserved (never negative)
 *  nextFreeAt()  when the oldest counted signup ages past 7 days (null when a slot is free now)
 *
 * All reads bypass the tenant scope (platform tables). Expired reservations fall back to "waiting" lazily.
 */
final class WhatsAppSlots
{
    public const int WINDOW_DAYS = 7;

    public const int DEFAULT_RESERVE_HOURS = 48;

    public const int NEXT_TIER = 200;

    public function cap(): int
    {
        return max(0, (int) PlatformSetting::get('whatsapp.onboarding_cap', (int) config('services.whatsapp.onboarding_cap', 10)));
    }

    public function windowStart(): CarbonImmutable
    {
        return CarbonImmutable::now()->subDays(self::WINDOW_DAYS);
    }

    public function used(): int
    {
        return CurrentWorkspace::bypass(fn (): int => WhatsappOnboarding::query()->where('completed_at', '>', $this->windowStart())->count());
    }

    public function reserved(): int
    {
        $this->expireReservations();

        return CurrentWorkspace::bypass(fn (): int => WhatsappWaitlistEntry::query()
            ->where('status', WaitlistStatus::Reserved->value)->where('reserved_until', '>', now())->count());
    }

    public function free(): int
    {
        return max(0, $this->cap() - $this->used() - $this->reserved());
    }

    /** Null when a slot is free right now. */
    public function nextFreeAt(): ?CarbonImmutable
    {
        if ($this->free() > 0) {
            return null;
        }

        return $this->upcomingFrees(1)->first()['at'] ?? null;
    }

    /**
     * Signups in the window ordered by when they free up (completed_at + 7 days), with the tenant that used it.
     *
     * @return Collection<int, array{at: CarbonImmutable, workspace_id: string, workspace_name: string}>
     */
    public function upcomingFrees(int $limit = 3): Collection
    {
        return CurrentWorkspace::bypass(fn (): Collection => WhatsappOnboarding::query()
            ->with('workspace:id,name')
            ->where('completed_at', '>', $this->windowStart())
            ->orderBy('completed_at')
            ->limit($limit)
            ->get()
            ->map(fn (WhatsappOnboarding $o): array => [
                'at' => $o->completed_at->addDays(self::WINDOW_DAYS),
                'workspace_id' => (string) $o->workspace_id,
                'workspace_name' => (string) ($o->workspace->name ?? '—'),
            ]));
    }

    /**
     * Signups per Dhaka day for the last 7 days (zero-filled, oldest first).
     *
     * @return list<array{day: string, count: int}>
     */
    public function dailySeries(int $days = self::WINDOW_DAYS): array
    {
        $tz = 'Asia/Dhaka';
        $from = CarbonImmutable::now($tz)->startOfDay()->subDays($days - 1);

        $rows = CurrentWorkspace::bypass(fn () => DB::table('whatsapp_onboardings')
            ->selectRaw("(completed_at at time zone '$tz')::date as day, count(*) as n")
            ->where('completed_at', '>=', $from->utc())
            ->groupByRaw('1')
            ->pluck('n', 'day'));

        $out = [];
        for ($i = 0; $i < $days; $i++) {
            $day = $from->addDays($i)->toDateString();
            $out[] = ['day' => $day, 'count' => (int) ($rows[$day] ?? 0)];
        }

        return $out;
    }

    /* ------------------------------------------------------------------ tenant gate */

    /**
     * Can this workspace start a WhatsApp Embedded Signup now? Reconnecting a number that is already live
     * here never needs a slot (pass its phone number id).
     */
    public function canStart(Workspace $workspace, ?string $phoneNumberId = null): bool
    {
        if ($phoneNumberId !== null && $this->isReconnect($workspace, $phoneNumberId)) {
            return true;
        }

        if ($this->activeReservation($workspace) !== null) {
            return true;
        }

        return $this->free() > 0;
    }

    public function isReconnect(Workspace $workspace, string $phoneNumberId): bool
    {
        return CurrentWorkspace::bypass(fn (): bool => Channel::query()->where('workspace_id', $workspace->id)
            ->where('type', 'whatsapp')->where('external_id', $phoneNumberId)->whereNull('disconnected_at')->exists());
    }

    public function activeReservation(Workspace $workspace): ?WhatsappWaitlistEntry
    {
        $this->expireReservations();

        return CurrentWorkspace::bypass(fn (): ?WhatsappWaitlistEntry => WhatsappWaitlistEntry::query()
            ->where('workspace_id', $workspace->id)->where('status', WaitlistStatus::Reserved->value)
            ->where('reserved_until', '>', now())->first());
    }

    public function openEntry(Workspace $workspace): ?WhatsappWaitlistEntry
    {
        return CurrentWorkspace::bypass(fn (): ?WhatsappWaitlistEntry => WhatsappWaitlistEntry::query()
            ->where('workspace_id', $workspace->id)->whereIn('status', WaitlistStatus::open())->first());
    }

    /**
     * Everything the tenant connect flow needs (Figma 34:140327 "Waitlisted").
     *
     * @return array<string, mixed>
     */
    public function statusFor(Workspace $workspace): array
    {
        $this->expireReservations();
        $entry = $this->openEntry($workspace);
        $queue = $this->queue();
        $position = $entry ? $queue->search(fn (WhatsappWaitlistEntry $e): bool => $e->id === $entry->id) : false;
        $waitingAhead = $entry && $entry->status === WaitlistStatus::Waiting
            ? $queue->takeWhile(fn (WhatsappWaitlistEntry $e): bool => $e->id !== $entry->id)->where('status', WaitlistStatus::Waiting)->count()
            : null;
        $reservation = $entry?->isActiveReservation() ? $entry : null;
        $free = $this->free();
        $waitingTotal = $queue->where('status', WaitlistStatus::Waiting)->count();
        $estimate = match (true) {
            $reservation !== null => null,
            $entry !== null => $waitingAhead === null ? null : $this->estimateFor($waitingAhead + 1),
            default => $this->estimateFor($waitingTotal + 1),
        };

        return [
            'can_start' => $reservation !== null || $free > 0,
            'cap' => $this->cap(),
            'used' => $this->used(),
            'free' => $free,
            'next_free_at' => $this->nextFreeAt()?->toIso8601String(),
            'waiting_total' => $waitingTotal,
            'estimated_at' => $estimate?->toIso8601String(),
            'priority' => ($entry?->effectivePriority() ?? $this->priorityFor($workspace))->value,
            'entry' => $entry === null ? null : [
                'id' => $entry->id,
                'status' => $entry->status->value,
                // Place among merchants still waiting (reserved ones already hold a slot).
                'position' => $waitingAhead !== null ? $waitingAhead + 1 : ($position === false ? null : $position + 1),
                'requested_at' => $entry->requested_at->toIso8601String(),
                'reserved_until' => $reservation?->reserved_until?->toIso8601String(),
                'estimated_at' => $entry->status === WaitlistStatus::Waiting ? $estimate?->toIso8601String() : null,
            ],
        ];
    }

    /**
     * Rough time the n-th waiting merchant gets a slot: free slots now, then each counted signup as it ages out,
     * repeating every 7 days at the current cap.
     */
    public function estimateFor(int $n): ?CarbonImmutable
    {
        $cap = $this->cap();
        if ($cap === 0 || $n < 1) {
            return null;
        }

        $times = array_fill(0, $this->free(), CarbonImmutable::now());
        foreach ($this->upcomingFrees($cap)->pluck('at') as $at) {
            $times[] = $at;
        }
        if ($times === []) {
            return CarbonImmutable::now()->addDays(self::WINDOW_DAYS);
        }

        $i = $n - 1;
        $cycle = intdiv($i, count($times));

        return $times[$i % count($times)]->addDays(self::WINDOW_DAYS * $cycle);
    }

    /* --------------------------------------------------------------------- waitlist */

    /**
     * Open entries in queue order.
     *
     * @return EloquentCollection<int, WhatsappWaitlistEntry>
     */
    public function queue(): EloquentCollection
    {
        return CurrentWorkspace::bypass(fn (): EloquentCollection => WhatsappWaitlistEntry::query()->queue()->get());
    }

    /**
     * paid (active/grace paid pass) > pilot (workspace settings `pilot: true`, a `pilot` plan, or no billing pass on
     * the default pilot plan) > trial (trial / free / expired). Admins can override per entry.
     */
    public function priorityFor(Workspace $workspace): WaitlistPriority
    {
        /** @var Subscription|null $sub */
        $sub = CurrentWorkspace::bypass(fn () => Subscription::query()->withoutGlobalScopes()->where('workspace_id', $workspace->id)->first());

        if ($sub !== null && in_array($sub->status, [SubscriptionStatus::Active, SubscriptionStatus::Grace], true) && $sub->plan_key !== 'free') {
            return WaitlistPriority::Paid;
        }

        if (($workspace->settings['pilot'] ?? false) === true || $sub?->plan_key === 'pilot' || ($sub === null && $workspace->plan === 'pilot')) {
            return WaitlistPriority::Pilot;
        }

        return WaitlistPriority::Trial;
    }

    /** Tenant joins the waitlist (idempotent: returns the open entry if there is one). */
    public function join(Workspace $workspace, ?User $user, ?string $note = null): WhatsappWaitlistEntry
    {
        return CurrentWorkspace::bypass(function () use ($workspace, $user, $note): WhatsappWaitlistEntry {
            return DB::transaction(function () use ($workspace, $user, $note): WhatsappWaitlistEntry {
                $existing = WhatsappWaitlistEntry::query()->where('workspace_id', $workspace->id)
                    ->whereIn('status', WaitlistStatus::open())->lockForUpdate()->first();
                if ($existing !== null) {
                    return $existing;
                }

                $now = CarbonImmutable::now();
                $entry = WhatsappWaitlistEntry::query()->create([
                    'workspace_id' => $workspace->id,
                    'requested_by' => $user?->id,
                    'priority' => $this->priorityFor($workspace),
                    'sort_key' => (int) $now->getPreciseTimestamp(3),
                    'status' => WaitlistStatus::Waiting,
                    'requested_at' => $now,
                    'note' => $note,
                ]);

                Audit::record('whatsapp.waitlist_joined', $entry, ['priority' => $entry->priority->value], workspaceId: $workspace->id);

                return $entry;
            });
        });
    }

    /** Refresh derived priorities of open entries (a trial may have paid since joining). */
    public function refreshPriorities(): void
    {
        CurrentWorkspace::bypass(function (): void {
            WhatsappWaitlistEntry::query()->with('workspace')->whereIn('status', WaitlistStatus::open())->get()
                ->each(function (WhatsappWaitlistEntry $e): void {
                    $p = $this->priorityFor($e->workspace);
                    if ($p !== $e->priority) {
                        $e->forceFill(['priority' => $p])->save();
                    }
                });
        });
    }

    /** Reservations past reserved_until go back to waiting (keeping their place). */
    public function expireReservations(): int
    {
        return CurrentWorkspace::bypass(function (): int {
            $expired = WhatsappWaitlistEntry::query()->where('status', WaitlistStatus::Reserved->value)
                ->where('reserved_until', '<=', now())->get();

            foreach ($expired as $e) {
                $e->forceFill(['status' => WaitlistStatus::Waiting, 'reserved_until' => null, 'reserved_at' => null, 'reserved_by' => null])->save();
                Audit::record('whatsapp.slot_reservation_expired', $e, [], actor: ActorType::System, workspaceId: $e->workspace_id);
            }

            return $expired->count();
        });
    }

    /* ------------------------------------------------------------------- recording */

    /**
     * Record a completed Embedded Signup (called by the WhatsApp connect flow after the channel is stored).
     * Reconnects of a number that was already live are not counted. Closes the workspace's open waitlist entry.
     */
    public function recordOnboarding(Workspace $workspace, ?Channel $channel, ?User $user, string $phoneNumberId, ?string $wabaId = null, bool $coexistence = false, ?CarbonInterface $at = null): WhatsappOnboarding
    {
        return CurrentWorkspace::bypass(function () use ($workspace, $channel, $user, $phoneNumberId, $wabaId, $coexistence, $at): WhatsappOnboarding {
            return DB::transaction(function () use ($workspace, $channel, $user, $phoneNumberId, $wabaId, $coexistence, $at): WhatsappOnboarding {
                $onboarding = WhatsappOnboarding::query()->create([
                    'workspace_id' => $workspace->id,
                    'channel_id' => $channel?->id,
                    'user_id' => $user?->id,
                    'phone_number_id' => $phoneNumberId,
                    'waba_id' => $wabaId,
                    'coexistence' => $coexistence,
                    'completed_at' => $at ?? now(),
                ]);

                $entry = WhatsappWaitlistEntry::query()->where('workspace_id', $workspace->id)
                    ->whereIn('status', WaitlistStatus::open())->lockForUpdate()->first();
                if ($entry !== null) {
                    $entry->forceFill(['status' => WaitlistStatus::Onboarded, 'onboarded_at' => now(), 'reserved_until' => null])->save();
                }

                return $onboarding;
            });
        });
    }
}
