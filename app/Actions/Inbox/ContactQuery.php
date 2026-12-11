<?php

declare(strict_types=1);

namespace App\Actions\Inbox;

use App\Models\Contact;
use App\Models\User;
use App\Support\BanglaDigits;
use Illuminate\Database\Eloquent\Builder;

/**
 * CRM list query. Filters: q (name / phone / email), channel, tag_id, has_orders (bool), district,
 * lead_stage, view (all | mine | new_7d | awaiting_reply), min_orders. Sort: recently active first.
 */
final class ContactQuery
{
    /** Orders that count towards LTV / order counts (not drafts, not cancelled). */
    public const array COUNTED = ['confirmed', 'packed', 'shipped', 'delivered', 'returned'];

    /**
     * @param  Builder<Contact>  $q
     * @return Builder<Contact>
     */
    public static function withStats(Builder $q): Builder
    {
        return $q->withCount([
            'orders as orders_count' => fn ($o) => $o->whereIn('status', self::COUNTED),
            'orders as delivered_count' => fn ($o) => $o->where('status', 'delivered'),
            'orders as returned_count' => fn ($o) => $o->where('status', 'returned'),
        ])->withSum(['orders as total_spent_minor' => fn ($o) => $o->whereIn('status', ['confirmed', 'packed', 'shipped', 'delivered'])], 'total_minor');
    }

    /**
     * @param  array<string, mixed>  $f
     * @return Builder<Contact>
     */
    public function handle(User $actor, array $f): Builder
    {
        $q = self::withStats(Contact::query()->with(['identities', 'tags']));

        if (filled($f['q'] ?? null)) {
            $raw = trim((string) $f['q']);
            $term = '%'.str_replace(['%', '_'], ['\%', '\_'], $raw).'%';
            $digits = preg_replace('/\D+/', '', BanglaDigits::toLatin($raw));
            $q->where(function (Builder $w) use ($term, $digits): void {
                $w->where('display_name', 'ilike', $term)->orWhere('email', 'ilike', $term)
                    ->orWhereHas('tags', fn ($t) => $t->where('name', 'ilike', $term));
                if (strlen((string) $digits) >= 4) {
                    $w->orWhere('phone', 'like', '%'.ltrim((string) $digits, '0').'%');
                }
            });
        }

        $q->when($f['channel'] ?? null, fn ($q, $v) => $q->whereHas('identities', fn ($i) => $i->where('channel_type', $v)))
            ->when($f['tag_id'] ?? null, fn ($q, $v) => $q->where(fn ($w) => $w->whereHas('tags', fn ($t) => $t->whereKey($v))
                ->orWhereHas('conversations.tags', fn ($t) => $t->whereKey($v))))
            ->when($f['district'] ?? null, fn ($q, $v) => $q->where('district', 'ilike', $v))
            ->when($f['lead_stage'] ?? null, fn ($q, $v) => $q->where('profile->lead_stage', $v))
            ->when(isset($f['has_orders']) && $f['has_orders'] !== '', function ($q) use ($f) {
                $has = filter_var($f['has_orders'], FILTER_VALIDATE_BOOL);

                return $has ? $q->whereHas('orders', fn ($o) => $o->whereIn('status', self::COUNTED))
                    : $q->whereDoesntHave('orders', fn ($o) => $o->whereIn('status', self::COUNTED));
            })
            ->when((int) ($f['min_orders'] ?? 0) > 0, fn ($q) => $q->has('orders', '>=', (int) $f['min_orders']));

        match ($f['view'] ?? 'all') {
            'mine' => $q->whereHas('conversations', fn ($c) => $c->where('assignee_user_id', $actor->id)),
            'new_7d' => $q->where('created_at', '>=', now()->subDays(7)),
            'awaiting_reply' => $q->whereHas('conversations', fn ($c) => $c->where('status', '!=', 'closed')->where('last_message_direction', 'inbound')),
            default => null,
        };

        return $q->orderByDesc('last_seen_at')->orderByDesc('id');
    }
}
