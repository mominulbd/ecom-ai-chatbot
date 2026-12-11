import { router } from '@inertiajs/react';
import {
    AlertTriangle,
    Check,
    Pencil,
    RotateCcw,
    Sparkles,
    Truck,
} from 'lucide-react';
import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SegmentedControl } from '@/components/ui/segmented-control';
import {
    Sheet,
    SheetBody,
    SheetContent,
    SheetDescription,
    SheetFooter,
    SheetHeader,
    SheetTitle,
} from '@/components/ui/sheet';
import { useT } from '@/i18n';
import { formatNumber, toLatinDigits } from '@/lib/format';
import { cn } from '@/lib/utils';
import { adjust as adjustRoute } from '@/routes/commerce/inventory';
import { ProductThumb } from './product-thumb';
import type { Product, Variant } from './types';

type Reason = 'restock' | 'return' | 'damage' | 'correction';
const REASONS: { key: Reason; icon: React.ReactNode }[] = [
    { key: 'restock', icon: <Truck /> },
    { key: 'return', icon: <RotateCcw /> },
    { key: 'damage', icon: <AlertTriangle /> },
    { key: 'correction', icon: <Pencil /> },
];

function parseQty(v: string): number | null {
    const s = toLatinDigits(v).replace(/[^\d+-]/g, '');

    if (s === '' || s === '+' || s === '-') {
        return null;
    }

    const n = parseInt(s, 10);

    return Number.isFinite(n) ? n : null;
}

function signed(n: number): string {
    return `${n > 0 ? '+' : ''}${formatNumber(n)}`;
}

/**
 * Adjust-stock drawer (Figma 85:4864): reason chips, add(±)/set-total mode, bulk apply, colour × size
 * matrix with per-row/column totals (falls back to a list when the product has one option or none).
 */
export function AdjustStockSheet({
    product,
    onClose,
}: {
    product: Product | null;
    onClose: () => void;
}) {
    const t = useT();
    const [reason, setReason] = React.useState<Reason>('restock');
    const [mode, setMode] = React.useState<'add' | 'set'>('add');
    const [values, setValues] = React.useState<Record<string, string>>({});
    const [bulk, setBulk] = React.useState('');
    const [note, setNote] = React.useState('');
    const [saving, setSaving] = React.useState(false);
    const variants = React.useMemo(
        () => (product?.variants ?? []).filter((v) => v.track_stock),
        [product],
    );

    React.useEffect(() => {
        setValues({});
        setBulk('');
        setNote('');
        setReason('restock');
        setMode('add');
    }, [product?.id]);

    const deltaOf = (v: Variant): number => {
        const q = parseQty(values[v.id] ?? '');

        if (q === null) {
            return 0;
        }

        return mode === 'add' ? q : q - v.stock_qty;
    };
    const changed = variants.filter((v) => deltaOf(v) !== 0);
    const total = changed.reduce((a, v) => a + deltaOf(v), 0);
    const waitingHelped = changed
        .filter(
            (v) =>
                v.available <= 0 &&
                v.stock_qty + deltaOf(v) - v.reserved_qty > 0,
        )
        .reduce((a, v) => a + (v.waitlist_count ?? 0), 0);

    const [rowOpt, colOpt] = product?.option_names ?? [];
    const rows = rowOpt
        ? [...new Set(variants.map((v) => v.options[rowOpt]).filter(Boolean))]
        : [];
    const cols = colOpt
        ? [...new Set(variants.map((v) => v.options[colOpt]).filter(Boolean))]
        : [];
    const isMatrix = rows.length > 0 && cols.length > 0;
    const find = (r: string, c: string) =>
        variants.find(
            (v) => v.options[rowOpt] === r && v.options[colOpt] === c,
        );

    const submit = () => {
        setSaving(true);
        router.post(
            adjustRoute().url,
            {
                reason,
                mode,
                note: note || null,
                items: changed.map((v) => ({
                    variant_id: v.id,
                    quantity:
                        mode === 'add' ? deltaOf(v) : v.stock_qty + deltaOf(v),
                })),
            },
            {
                preserveScroll: true,
                onSuccess: onClose,
                onFinish: () => setSaving(false),
            },
        );
    };

    const cell = (v: Variant) => {
        const d = deltaOf(v);
        const raw = values[v.id] ?? '';

        return (
            <div className="flex flex-col items-center gap-1">
                <span
                    className={cn(
                        'text-caption',
                        v.available <= 0 ? 'text-danger-text' : 'text-tertiary',
                    )}
                >
                    {v.available <= 0
                        ? t('commerce.stock.out')
                        : t('commerce.adjust.now', {
                              n: formatNumber(v.stock_qty),
                          })}
                </span>
                <Input
                    size="sm"
                    inputMode="numeric"
                    aria-label={`${v.title} (${t('commerce.adjust.now', { n: formatNumber(v.stock_qty) })})`}
                    className={cn(
                        'text-center tabular',
                        d !== 0 && 'text-brand-text',
                    )}
                    containerClassName={cn(
                        'w-20',
                        d !== 0 && '[&>div]:border-brand',
                    )}
                    value={raw}
                    placeholder={
                        mode === 'add' ? '0' : formatNumber(v.stock_qty)
                    }
                    onChange={(e) =>
                        setValues((p) => ({ ...p, [v.id]: e.target.value }))
                    }
                />
                <span className="text-caption text-tertiary tabular">
                    {d !== 0
                        ? `→ ${formatNumber(v.stock_qty + d)}`
                        : t('commerce.adjust.unchanged')}
                </span>
                {v.waitlist_count ? (
                    <span className="text-caption text-brand-text">
                        {t('commerce.inventory.waiting', {
                            count: formatNumber(v.waitlist_count),
                        })}
                    </span>
                ) : null}
            </div>
        );
    };

    return (
        <Sheet open={product !== null} onOpenChange={(o) => !o && onClose()}>
            <SheetContent width="lg" closeLabel={t('core.common.close')}>
                <SheetHeader>
                    <SheetTitle>{t('commerce.adjust.title')}</SheetTitle>
                    {product ? (
                        <SheetDescription asChild>
                            <div className="flex items-center gap-3 pt-2">
                                <ProductThumb
                                    url={product.image_url}
                                    seed={product.name}
                                />
                                <div className="min-w-0">
                                    <div className="truncate text-label text-primary">
                                        {product.name}
                                    </div>
                                    <div className="text-caption text-tertiary">
                                        {[
                                            product.sku,
                                            t('commerce.adjust.variant_count', {
                                                count: formatNumber(
                                                    variants.length,
                                                ),
                                            }),
                                            (product.option_names ?? []).join(
                                                ' × ',
                                            ),
                                        ]
                                            .filter(Boolean)
                                            .join(' · ')}
                                    </div>
                                </div>
                            </div>
                        </SheetDescription>
                    ) : null}
                </SheetHeader>
                <SheetBody className="flex flex-col gap-5">
                    <div className="flex flex-col gap-2">
                        <span className="text-label text-primary">
                            {t('commerce.adjust.reason')}
                        </span>
                        <div
                            className="flex flex-wrap gap-2"
                            role="radiogroup"
                            aria-label={t('commerce.adjust.reason')}
                        >
                            {REASONS.map((r) => (
                                <button
                                    key={r.key}
                                    type="button"
                                    role="radio"
                                    aria-checked={reason === r.key}
                                    onClick={() => setReason(r.key)}
                                    className={cn(
                                        'inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-label-sm [&_svg]:size-4',
                                        reason === r.key
                                            ? 'border-brand bg-brand-subtle text-brand-text'
                                            : 'border-default text-secondary hover:bg-hover',
                                    )}
                                >
                                    {r.icon}
                                    {t(`commerce.reason.${r.key}`)}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="flex flex-wrap items-end gap-4">
                        <div className="flex flex-col gap-2">
                            <span className="text-label text-primary">
                                {t('commerce.adjust.mode')}
                            </span>
                            <SegmentedControl
                                label={t('commerce.adjust.mode')}
                                value={mode}
                                onValueChange={(m) => {
                                    setMode(m);
                                    setValues({});
                                }}
                                options={[
                                    {
                                        value: 'add',
                                        label: t('commerce.adjust.mode_add'),
                                    },
                                    {
                                        value: 'set',
                                        label: t('commerce.adjust.mode_set'),
                                    },
                                ]}
                            />
                        </div>
                        <div className="flex min-w-0 flex-1 flex-col gap-2">
                            <span className="text-label text-primary">
                                {t('commerce.adjust.bulk')}
                            </span>
                            <div className="flex gap-2">
                                <Input
                                    size="sm"
                                    inputMode="numeric"
                                    value={bulk}
                                    onChange={(e) => setBulk(e.target.value)}
                                    placeholder={mode === 'add' ? '+10' : '20'}
                                    containerClassName="flex-1"
                                    aria-label={t('commerce.adjust.bulk')}
                                />
                                <Button
                                    size="sm"
                                    variant="secondary"
                                    disabled={parseQty(bulk) === null}
                                    onClick={() =>
                                        setValues(
                                            Object.fromEntries(
                                                variants.map((v) => [
                                                    v.id,
                                                    bulk,
                                                ]),
                                            ),
                                        )
                                    }
                                >
                                    {t('commerce.adjust.apply_all')}
                                </Button>
                            </div>
                        </div>
                    </div>

                    {variants.length === 0 ? (
                        <p className="rounded-md bg-subtle px-4 py-6 text-center text-body-sm text-secondary">
                            {t('commerce.adjust.untracked')}
                        </p>
                    ) : isMatrix ? (
                        <div className="overflow-x-auto rounded-lg border border-default">
                            <table className="w-full text-body-sm">
                                <thead className="bg-subtle text-caption text-secondary">
                                    <tr>
                                        <th className="px-3 py-2 text-start font-medium">
                                            {rowOpt} \ {colOpt}
                                        </th>
                                        {cols.map((c) => (
                                            <th
                                                key={c}
                                                className="px-2 py-2 font-medium"
                                            >
                                                {c}
                                            </th>
                                        ))}
                                        <th className="px-3 py-2 font-medium">
                                            {t('commerce.adjust.total')}
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-subtle">
                                    {rows.map((r) => {
                                        const rv = cols
                                            .map((c) => find(r, c))
                                            .filter(Boolean) as Variant[];
                                        const now = rv.reduce(
                                            (a, v) => a + v.stock_qty,
                                            0,
                                        );
                                        const d = rv.reduce(
                                            (a, v) => a + deltaOf(v),
                                            0,
                                        );

                                        return (
                                            <tr key={r} className="align-top">
                                                <td className="px-3 py-3">
                                                    <div className="text-label text-primary">
                                                        {r}
                                                    </div>
                                                    <div className="text-caption text-tertiary">
                                                        {t(
                                                            'commerce.adjust.now',
                                                            {
                                                                n: formatNumber(
                                                                    now,
                                                                ),
                                                            },
                                                        )}
                                                    </div>
                                                </td>
                                                {cols.map((c) => {
                                                    const v = find(r, c);

                                                    return (
                                                        <td
                                                            key={c}
                                                            className="px-2 py-3"
                                                        >
                                                            {v ? (
                                                                cell(v)
                                                            ) : (
                                                                <span className="block text-center text-tertiary">
                                                                    —
                                                                </span>
                                                            )}
                                                        </td>
                                                    );
                                                })}
                                                <td className="px-3 py-3 text-center">
                                                    <div
                                                        className={cn(
                                                            'text-label tabular',
                                                            d > 0
                                                                ? 'text-success-text'
                                                                : d < 0
                                                                  ? 'text-danger-text'
                                                                  : 'text-tertiary',
                                                        )}
                                                    >
                                                        {signed(d)}
                                                    </div>
                                                    <div className="text-caption text-tertiary tabular">
                                                        {formatNumber(now)} →{' '}
                                                        {formatNumber(now + d)}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                                <tfoot className="bg-subtle">
                                    <tr>
                                        <td className="px-3 py-3 text-label text-primary">
                                            {t('commerce.adjust.total')}
                                        </td>
                                        {cols.map((c) => {
                                            const cv = rows
                                                .map((r) => find(r, c))
                                                .filter(Boolean) as Variant[];
                                            const now = cv.reduce(
                                                (a, v) => a + v.stock_qty,
                                                0,
                                            );
                                            const d = cv.reduce(
                                                (a, v) => a + deltaOf(v),
                                                0,
                                            );

                                            return (
                                                <td
                                                    key={c}
                                                    className="px-2 py-3 text-center"
                                                >
                                                    <div
                                                        className={cn(
                                                            'text-label tabular',
                                                            d > 0
                                                                ? 'text-success-text'
                                                                : d < 0
                                                                  ? 'text-danger-text'
                                                                  : 'text-tertiary',
                                                        )}
                                                    >
                                                        {signed(d)}
                                                    </div>
                                                    <div className="text-caption text-tertiary tabular">
                                                        {formatNumber(now)} →{' '}
                                                        {formatNumber(now + d)}
                                                    </div>
                                                </td>
                                            );
                                        })}
                                        <td className="px-3 py-3 text-center">
                                            <div className="text-label text-success-text tabular">
                                                {signed(total)}
                                            </div>
                                        </td>
                                    </tr>
                                </tfoot>
                            </table>
                        </div>
                    ) : (
                        <ul className="divide-y divide-subtle rounded-lg border border-default">
                            {variants.map((v) => (
                                <li
                                    key={v.id}
                                    className="flex items-center gap-3 px-4 py-3"
                                >
                                    <div className="min-w-0 flex-1">
                                        <div className="text-label text-primary">
                                            {v.title}
                                        </div>
                                        {v.sku ? (
                                            <div className="text-caption text-tertiary">
                                                {v.sku}
                                            </div>
                                        ) : null}
                                    </div>
                                    {cell(v)}
                                </li>
                            ))}
                        </ul>
                    )}

                    <div className="flex flex-col gap-2">
                        <label
                            htmlFor="adjust-note"
                            className="text-label text-primary"
                        >
                            {t('commerce.adjust.note')}
                        </label>
                        <Input
                            id="adjust-note"
                            value={note}
                            onChange={(e) => setNote(e.target.value)}
                            maxLength={500}
                            placeholder={t('commerce.adjust.note_placeholder')}
                        />
                    </div>

                    {changed.length > 0 ? (
                        <div className="flex gap-3 rounded-lg bg-accent-subtle p-4">
                            <Sparkles className="size-5 shrink-0 text-accent-text" />
                            <div className="text-body-sm">
                                <div className="text-label text-accent-text">
                                    {t('commerce.adjust.summary', {
                                        units: signed(total),
                                        variants: formatNumber(changed.length),
                                    })}
                                </div>
                                <p className="mt-1 text-secondary">
                                    {waitingHelped > 0
                                        ? t('commerce.adjust.summary_waiting', {
                                              count: formatNumber(
                                                  waitingHelped,
                                              ),
                                          })
                                        : t('commerce.adjust.summary_ai')}
                                </p>
                            </div>
                        </div>
                    ) : null}
                </SheetBody>
                <SheetFooter className="items-center">
                    <span className="me-auto text-caption text-tertiary">
                        {t('commerce.adjust.logged_as', {
                            reason: t(`commerce.reason.${reason}`),
                        })}
                    </span>
                    <Button variant="ghost" onClick={onClose}>
                        {t('core.common.cancel')}
                    </Button>
                    <Button
                        leadingIcon={<Check />}
                        loading={saving}
                        disabled={changed.length === 0}
                        onClick={submit}
                    >
                        {t('commerce.adjust.save', { units: signed(total) })}
                    </Button>
                </SheetFooter>
            </SheetContent>
        </Sheet>
    );
}
