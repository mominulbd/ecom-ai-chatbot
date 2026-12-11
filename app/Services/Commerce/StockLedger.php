<?php

declare(strict_types=1);

namespace App\Services\Commerce;

use App\Enums\ActorType;
use App\Enums\StockMovementReason;
use App\Exceptions\DomainException;
use App\Models\CommerceSetting;
use App\Models\Order;
use App\Models\ProductVariant;
use App\Models\StockMovement;
use App\Models\User;
use Illuminate\Support\Collection;

/**
 * Every on-hand / reserved stock change goes through here (row locks + a stock_movements row).
 *
 * Model: available = stock_qty − reserved_qty.
 *  - confirm  → reserve   (reserved += q, needs available ≥ q unless oversell is allowed)
 *  - ship     → sell      (on hand −= q, reserved −= q)
 *  - cancel   → release   (reserved −= q)            [from confirmed / packed]
 *  - return   → restock   (on hand += q)             [from shipped / delivered]
 * Untracked variants (track_stock = false) are skipped. Call inside a DB transaction.
 */
final class StockLedger
{
    public function __construct(private ?User $actor = null, private ActorType $actorType = ActorType::User) {}

    public static function as(?User $actor, ?ActorType $type = null): self
    {
        return new self($actor, $type ?? ($actor ? ActorType::User : ActorType::System));
    }

    /**
     * @param  array<string, int>  $lines  variant id => quantity
     */
    public function reserve(Order $order, array $lines): void
    {
        $variants = $this->lock(array_keys($lines));
        $oversell = CommerceSetting::current()->rule('allow_oversell');
        $issues = [];
        foreach ($lines as $id => $qty) {
            $v = $variants->get($id);
            if ($v === null) {
                $issues[] = ['variant_id' => $id, 'requested' => $qty, 'available' => 0];
            } elseif ($v->track_stock && ! $oversell && $v->available() < $qty) {
                $issues[] = ['variant_id' => $id, 'requested' => $qty, 'available' => $v->available()];
            }
        }
        if ($issues !== []) {
            throw self::insufficient($issues);
        }
        foreach ($lines as $id => $qty) {
            $this->apply($variants->get($id), 0, $qty, StockMovementReason::Reserved, $order);
        }
    }

    /** @param  array<string, int>  $lines */
    public function release(Order $order, array $lines): void
    {
        $variants = $this->lock(array_keys($lines), withTrashed: true);
        foreach ($lines as $id => $qty) {
            if ($v = $variants->get($id)) {
                $this->apply($v, 0, -min($qty, max(0, $v->reserved_qty)), StockMovementReason::Released, $order);
            }
        }
    }

    /** @param  array<string, int>  $lines */
    public function sell(Order $order, array $lines): void
    {
        $variants = $this->lock(array_keys($lines), withTrashed: true);
        foreach ($lines as $id => $qty) {
            if ($v = $variants->get($id)) {
                $this->apply($v, -$qty, -min($qty, max(0, $v->reserved_qty)), StockMovementReason::Sale, $order);
            }
        }
    }

    /** @param  array<string, int>  $lines */
    public function restock(Order $order, array $lines): void
    {
        $variants = $this->lock(array_keys($lines), withTrashed: true);
        foreach ($lines as $id => $qty) {
            if ($v = $variants->get($id)) {
                $this->apply($v, $qty, 0, StockMovementReason::Return, $order);
            }
        }
    }

    /**
     * Manual adjustment: `$change` is a delta (mode add) or the new on-hand total (mode set).
     */
    public function adjust(ProductVariant $variant, int $change, string $mode, StockMovementReason $reason, ?string $note = null): ?StockMovement
    {
        $v = $this->lock([$variant->id])->first() ?? throw DomainException::make('NOT_FOUND', __('commerce.errors.variant_not_found'), 404);
        $delta = $mode === 'set' ? $change - $v->stock_qty : $change;
        if ($v->stock_qty + $delta < 0) {
            throw DomainException::make('NEGATIVE_STOCK', __('commerce.errors.negative_stock'), 422, ['quantity' => [__('commerce.errors.negative_stock')]]);
        }
        if ($delta === 0) {
            return null;
        }

        return $this->apply($v, $delta, 0, $reason, null, $note, force: true);
    }

    /** Initial stock / CSV import: set on hand and log it. */
    public function initial(ProductVariant $variant, int $qty, StockMovementReason $reason = StockMovementReason::Initial): void
    {
        if ($qty !== 0) {
            StockMovement::query()->create([
                'product_id' => $variant->product_id, 'variant_id' => $variant->id, 'reason' => $reason,
                'delta' => $qty, 'on_hand_after' => (int) $variant->stock_qty, 'reserved_after' => (int) $variant->reserved_qty,
                'actor_type' => $this->actorType, 'actor_user_id' => $this->actor?->id,
            ]);
        }
    }

    private function apply(ProductVariant $v, int $delta, int $reservedDelta, StockMovementReason $reason, ?Order $order, ?string $note = null, bool $force = false): ?StockMovement
    {
        if ((! $v->track_stock && ! $force) || ($delta === 0 && $reservedDelta === 0)) {
            return null;
        }
        $v->stock_qty += $delta;
        $v->reserved_qty = max(0, (int) $v->reserved_qty + $reservedDelta);
        $v->save();

        return StockMovement::query()->create([
            'product_id' => $v->product_id,
            'variant_id' => $v->id,
            'order_id' => $order?->id,
            'reason' => $reason,
            'delta' => $delta,
            'reserved_delta' => $reservedDelta,
            'on_hand_after' => $v->stock_qty,
            'reserved_after' => $v->reserved_qty,
            'note' => $note,
            'actor_type' => $this->actorType,
            'actor_user_id' => $this->actor?->id,
        ]);
    }

    /**
     * Lock variants in id order (avoids deadlocks).
     *
     * @param  list<string>  $ids
     * @return Collection<string, ProductVariant>
     */
    private function lock(array $ids, bool $withTrashed = false): Collection
    {
        sort($ids);

        return ProductVariant::query()
            ->when($withTrashed, fn ($q) => $q->withTrashed())
            ->whereIn('id', $ids)
            ->orderBy('id')
            ->lockForUpdate()
            ->get()
            ->keyBy('id');
    }

    /**
     * @param  list<array{variant_id: string, requested: int, available: int}>  $issues
     */
    public static function insufficient(array $issues): DomainException
    {
        return DomainException::make('INSUFFICIENT_STOCK', __('commerce.errors.insufficient_stock'), 409, [
            'items' => array_map(fn ($i) => __('commerce.errors.insufficient_line', ['available' => $i['available'], 'requested' => $i['requested']]), $issues),
        ]);
    }
}
