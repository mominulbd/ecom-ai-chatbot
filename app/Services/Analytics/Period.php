<?php

declare(strict_types=1);

namespace App\Services\Analytics;

use Carbon\CarbonImmutable;
use Carbon\CarbonPeriod;

/**
 * A reporting window in the workspace timezone (Asia/Dhaka by default): whole local days, `from` 00:00 to `to` 23:59:59.
 * The previous period is the same number of days immediately before.
 */
final readonly class Period
{
    public const array PRESETS = ['today', '7d', '30d', '90d', 'month', 'custom'];

    public const array CHANNELS = ['messenger', 'fb_comments', 'instagram', 'whatsapp', 'tiktok'];

    /**
     * @param  list<string>  $channels  empty = all channels
     */
    public function __construct(
        public CarbonImmutable $from,
        public CarbonImmutable $to,
        public string $preset,
        public bool $compare,
        public array $channels,
        public string $timezone,
        public ?string $agentId = null,
    ) {}

    /**
     * @param  array{preset?: string|null, from?: string|null, to?: string|null, compare?: bool|string|null, channels?: list<string>|string|null, agent_id?: string|null}  $input
     */
    public static function fromInput(array $input, string $timezone = 'Asia/Dhaka', ?CarbonImmutable $now = null): self
    {
        $now = ($now ?? CarbonImmutable::now())->setTimezone($timezone);
        $today = $now->startOfDay();
        $preset = (string) ($input['preset'] ?? '30d');
        $customFrom = $input['from'] ?? null;
        $customTo = $input['to'] ?? null;

        if (! empty($customFrom) && ! empty($customTo)) {
            $preset = 'custom';
        } elseif ($preset === 'custom') {
            $preset = '30d'; // `custom` without both dates: fall back instead of reading missing keys
        }

        [$from, $to] = match ($preset) {
            'today' => [$today, $today],
            '7d' => [$today->subDays(6), $today],
            '90d' => [$today->subDays(89), $today],
            'month' => [$today->startOfMonth(), $today->endOfMonth()->startOfDay()],
            'custom' => [
                CarbonImmutable::parse((string) $customFrom, $timezone)->startOfDay(),
                CarbonImmutable::parse((string) $customTo, $timezone)->startOfDay(),
            ],
            default => [$today->subDays(29), $today],
        };

        if ($preset !== 'custom' && ! in_array($preset, self::PRESETS, true)) {
            $preset = '30d';
        }

        if ($to->lessThan($from)) {
            [$from, $to] = [$to, $from];
        }

        $channels = $input['channels'] ?? [];
        if (is_string($channels)) {
            $channels = array_filter(explode(',', $channels));
        }
        $channels = array_values(array_intersect(self::CHANNELS, (array) $channels));
        if (count($channels) === count(self::CHANNELS)) {
            $channels = [];
        }

        $compare = filter_var($input['compare'] ?? true, FILTER_VALIDATE_BOOLEAN);

        return new self($from, $to, $preset, $compare, $channels, $timezone, $input['agent_id'] ?? null);
    }

    /** Number of local days in the window (inclusive). */
    public function days(): int
    {
        return (int) $this->from->diffInDays($this->to) + 1;
    }

    public function previous(): self
    {
        $days = $this->days();

        return new self(
            $this->from->subDays($days),
            $this->from->subDay(),
            $this->preset,
            false,
            $this->channels,
            $this->timezone,
            $this->agentId,
        );
    }

    /** UTC instant at the start of `from`. */
    public function startUtc(): CarbonImmutable
    {
        return $this->from->startOfDay()->utc();
    }

    /** UTC instant at the end of `to` (exclusive upper bound = next local midnight). */
    public function endUtc(): CarbonImmutable
    {
        return $this->to->addDay()->startOfDay()->utc();
    }

    /**
     * @return list<string> Y-m-d local days
     */
    public function dayKeys(): array
    {
        $keys = [];
        foreach (CarbonPeriod::create($this->from, $this->to) as $day) {
            $keys[] = $day->format('Y-m-d');
        }

        return $keys;
    }

    public function filtersChannel(): bool
    {
        return $this->channels !== [];
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(): array
    {
        $prev = $this->previous();

        return [
            'preset' => $this->preset,
            'from' => $this->from->format('Y-m-d'),
            'to' => $this->to->format('Y-m-d'),
            'days' => $this->days(),
            'compare' => $this->compare,
            'channels' => $this->channels,
            'timezone' => $this->timezone,
            'agent_id' => $this->agentId,
            'previous' => ['from' => $prev->from->format('Y-m-d'), 'to' => $prev->to->format('Y-m-d')],
        ];
    }
}
