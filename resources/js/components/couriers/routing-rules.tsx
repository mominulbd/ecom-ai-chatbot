import {
    ArrowDown,
    ArrowRight,
    ArrowUp,
    GripVertical,
    MoreHorizontal,
    Pencil,
    Play,
    Plus,
    Trash2,
} from 'lucide-react';
import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Dialog,
    DialogBody,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Field } from '@/components/ui/field';
import { IconButton } from '@/components/ui/icon-button';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { toast } from '@/components/ui/toaster';
import { useT } from '@/i18n';
import type { TFunction } from '@/i18n';
import { formatBDT, localizeDigits } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
    simulate as simulateRoute,
    update as rulesRoute,
} from '@/routes/couriers/rules';
import { update as settingsRoute } from '@/routes/couriers/settings';
import { courierFetch, CourierApiError } from './api';
import type { CourierAccount, CourierCode, RoutingRule, Zone } from './types';

const ZONES: Zone[] = ['inside_dhaka', 'sub_area', 'outside_dhaka'];
const CONDITIONS: RoutingRule['condition'][] = [
    'zone',
    'district',
    'weight_or_value',
    'cod_above',
    'success_below',
    'default',
];
const ACTIONS: RoutingRule['action'][] = [
    'book',
    'advance_then_book',
    'team_call',
    'hold',
];

/** Courier chip colours (brand-ish but token based). */
const CHIP: Partial<Record<CourierCode, string>> = {
    steadfast: 'bg-success-subtle text-success-text',
    pathao: 'bg-danger-subtle text-danger-text',
    carrybee: 'bg-warning-subtle text-warning-text',
    redx: 'bg-danger-subtle text-danger-text',
};

export function conditionLabel(rule: RoutingRule, t: TFunction): string {
    const p = rule.params ?? {};
    switch (rule.condition) {
        case 'zone': {
            const zones = (p.zones ?? []).map((z) =>
                z === 'sub_area'
                    ? `${t('couriers.zones.sub_area')} (${t('couriers.zones.sub_area_hint')})`
                    : t(`couriers.zones.${z}`),
            );

            return t('couriers.routing.zone_is', { zone: zones.join(', ') });
        }
        case 'district':
            return t('couriers.routing.district_is', {
                districts: (p.districts ?? []).join(', '),
            });
        case 'weight_or_value': {
            const parts = [
                p.weight_grams_gt
                    ? t('couriers.routing.weight_gt', {
                          kg: p.weight_grams_gt / 1000,
                      })
                    : null,
                p.value_minor_gt
                    ? t('couriers.routing.value_gt', {
                          amount: formatBDT(p.value_minor_gt),
                      })
                    : null,
            ].filter(Boolean);

            return parts.join(` ${t('couriers.routing.or')} `);
        }
        case 'cod_above':
            return t('couriers.routing.cod_gt', {
                amount: formatBDT(p.cod_minor_gt ?? 0),
            });
        case 'success_below':
            return t('couriers.routing.success_lt', { rate: p.rate_lt ?? 50 });
        default:
            return t('couriers.routing.conditions.default');
    }
}

export function RoutingRules({
    rules: initial,
    accounts,
    enabled,
    canManage,
    onSaved,
}: {
    rules: RoutingRule[];
    accounts: CourierAccount[];
    enabled: boolean;
    canManage: boolean;
    onSaved: () => void;
}) {
    const t = useT();
    const [rules, setRules] = React.useState(initial);
    const [editing, setEditing] = React.useState<{
        index: number | null;
        rule: RoutingRule;
    } | null>(null);
    const [auto, setAuto] = React.useState(enabled);
    const [simulating, setSimulating] = React.useState(false);
    const [sim, setSim] = React.useState<{
        orders: number;
        by_rule: Record<string, number>;
    } | null>(null);

    React.useEffect(() => setRules(initial), [initial]);
    React.useEffect(() => setAuto(enabled), [enabled]);

    const names = Object.fromEntries(
        accounts.map((a) => [a.courier, a.name]),
    ) as Record<string, string>;
    const courierName = (c: CourierCode | null) => (c ? (names[c] ?? c) : '');

    const persist = async (next: RoutingRule[]) => {
        const prev = rules;
        setRules(next);
        try {
            await courierFetch(rulesRoute.url(), {
                method: 'PUT',
                body: {
                    rules: next.map((r) => ({
                        id: r.id,
                        condition: r.condition,
                        params: r.params,
                        action: r.action,
                        courier: r.courier,
                        backup_courier: r.backup_courier,
                        is_active: r.is_active,
                    })),
                },
            });
            toast.success(t('couriers.routing.saved'));
            onSaved();
        } catch (e) {
            setRules(prev);
            toast.error(e instanceof CourierApiError ? e.message : String(e));
        }
    };

    const move = (i: number, d: -1 | 1) => {
        const next = [...rules];
        const [r] = next.splice(i, 1);
        next.splice(i + d, 0, r);
        void persist(next);
    };

    const toggleAuto = async (v: boolean) => {
        setAuto(v);
        try {
            await courierFetch(settingsRoute.url(), {
                method: 'PATCH',
                body: { auto_select: v },
            });
            onSaved();
        } catch {
            setAuto(!v);
        }
    };

    const simulate = async () => {
        setSimulating(true);
        try {
            const res = await courierFetch<{
                data: { orders: number; by_rule: Record<string, number> };
            }>(simulateRoute.url(), { method: 'POST', body: {} });
            setSim(res.data);
            toast.success(
                t('couriers.routing.simulated', { count: res.data.orders }),
            );
        } finally {
            setSimulating(false);
        }
    };

    return (
        <section className="flex flex-col gap-4 rounded-lg border border-default bg-surface p-5 shadow-xs">
            <header className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                    <h2 className="text-title text-primary">
                        {t('couriers.routing_card.title')}
                    </h2>
                    <p className="text-body-sm text-secondary">
                        {t('couriers.routing_card.description')}
                    </p>
                </div>
                <Switch
                    checked={auto}
                    onCheckedChange={toggleAuto}
                    disabled={!canManage}
                    aria-label={t('couriers.routing_card.title')}
                />
            </header>

            {rules.length === 0 ? (
                <p className="rounded-md bg-subtle px-3 py-3 text-body-sm text-secondary">
                    {t('couriers.routing.empty')}
                </p>
            ) : (
                <ol
                    className={cn('flex flex-col gap-2', !auto && 'opacity-60')}
                >
                    {rules.map((r, i) => {
                        const count = sim
                            ? (sim.by_rule[r.id ?? ''] ?? 0)
                            : (r.matched_count ?? 0);

                        return (
                            <li
                                key={r.id ?? i}
                                className={cn(
                                    'flex min-h-[54px] flex-wrap items-center gap-2 rounded-md border border-default px-3 py-2',
                                    !r.is_active && 'opacity-50',
                                )}
                            >
                                <GripVertical
                                    className="size-4 text-tertiary"
                                    aria-hidden
                                />
                                <span className="flex size-6 items-center justify-center rounded-full bg-subtle text-label-sm text-secondary">
                                    {localizeDigits(i + 1)}
                                </span>
                                <span className="text-body-sm text-secondary">
                                    {r.condition === 'default'
                                        ? ''
                                        : t('couriers.routing.if')}
                                </span>
                                <span className="rounded-sm bg-subtle px-2 py-1 text-label text-primary">
                                    {conditionLabel(r, t)}
                                </span>
                                <ArrowRight
                                    className="size-4 text-tertiary"
                                    aria-hidden
                                />
                                {r.action !== 'book' ? (
                                    <span className="rounded-sm bg-info-subtle px-2 py-1 text-label text-info-text">
                                        {t(
                                            `couriers.routing.actions.${r.action}`,
                                        )}
                                        {r.action === 'advance_then_book' &&
                                        r.courier
                                            ? ` ${courierName(r.courier)}`
                                            : ''}
                                    </span>
                                ) : (
                                    <span
                                        className={cn(
                                            'rounded-sm px-2 py-1 text-label',
                                            CHIP[r.courier as CourierCode] ??
                                                'bg-brand-subtle text-brand-text',
                                        )}
                                    >
                                        {courierName(r.courier)}
                                        {r.backup_courier
                                            ? ` · ${t('couriers.routing.backup', { courier: courierName(r.backup_courier) })}`
                                            : ''}
                                    </span>
                                )}
                                <span className="flex-1" />
                                <span className="text-caption text-tertiary tabular">
                                    {t('couriers.routing.orders', { count })}
                                </span>
                                {canManage ? (
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <IconButton
                                                size="sm"
                                                label={t('couriers.card.more')}
                                                icon={<MoreHorizontal />}
                                            />
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end">
                                            <DropdownMenuItem
                                                onSelect={() =>
                                                    setEditing({
                                                        index: i,
                                                        rule: r,
                                                    })
                                                }
                                            >
                                                <Pencil />{' '}
                                                {t('couriers.routing.edit')}
                                            </DropdownMenuItem>
                                            <DropdownMenuItem
                                                disabled={i === 0}
                                                onSelect={() => move(i, -1)}
                                            >
                                                <ArrowUp />{' '}
                                                {t('couriers.routing.move_up')}
                                            </DropdownMenuItem>
                                            <DropdownMenuItem
                                                disabled={
                                                    i === rules.length - 1
                                                }
                                                onSelect={() => move(i, 1)}
                                            >
                                                <ArrowDown />{' '}
                                                {t(
                                                    'couriers.routing.move_down',
                                                )}
                                            </DropdownMenuItem>
                                            <DropdownMenuSeparator />
                                            <DropdownMenuItem
                                                variant="destructive"
                                                onSelect={() =>
                                                    void persist(
                                                        rules.filter(
                                                            (_, j) => j !== i,
                                                        ),
                                                    )
                                                }
                                            >
                                                <Trash2 />{' '}
                                                {t('couriers.routing.delete')}
                                            </DropdownMenuItem>
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                ) : null}
                            </li>
                        );
                    })}
                </ol>
            )}

            {canManage ? (
                <div className="flex flex-wrap gap-2">
                    <Button
                        variant="ghost"
                        size="sm"
                        leadingIcon={<Plus />}
                        onClick={() =>
                            setEditing({
                                index: null,
                                rule: {
                                    id: null,
                                    condition: 'zone',
                                    params: { zones: ['inside_dhaka'] },
                                    action: 'book',
                                    courier: accounts[0]?.courier ?? null,
                                    backup_courier: null,
                                    is_active: true,
                                },
                            })
                        }
                    >
                        {t('couriers.routing.add')}
                    </Button>
                    <Button
                        variant="ghost"
                        size="sm"
                        leadingIcon={<Play />}
                        loading={simulating}
                        onClick={simulate}
                    >
                        {t('couriers.routing.simulate')}
                    </Button>
                </div>
            ) : null}

            {editing ? (
                <RuleDialog
                    rule={editing.rule}
                    accounts={accounts}
                    onClose={() => setEditing(null)}
                    onSave={(rule) => {
                        const next = [...rules];
                        if (editing.index === null) {
                            const def = next.findIndex(
                                (r) => r.condition === 'default',
                            );
                            next.splice(
                                def === -1 ? next.length : def,
                                0,
                                rule,
                            );
                        } else {
                            next[editing.index] = rule;
                        }
                        setEditing(null);
                        void persist(next);
                    }}
                />
            ) : null}
        </section>
    );
}

function RuleDialog({
    rule,
    accounts,
    onClose,
    onSave,
}: {
    rule: RoutingRule;
    accounts: CourierAccount[];
    onClose: () => void;
    onSave: (r: RoutingRule) => void;
}) {
    const t = useT();
    const [r, setR] = React.useState<RoutingRule>(rule);
    const set = (patch: Partial<RoutingRule>) =>
        setR((x) => ({ ...x, ...patch }));
    const setP = (patch: Partial<RoutingRule['params']>) =>
        setR((x) => ({ ...x, params: { ...x.params, ...patch } }));
    const num = (v: string) => (v.trim() === '' ? null : Number(v));
    const courierSelect = (
        value: CourierCode | null,
        onChange: (c: CourierCode | null) => void,
        allowNone: boolean,
        label: string,
    ) => (
        <Field label={label}>
            {(ids) => (
                <Select
                    value={value ?? 'none'}
                    onValueChange={(v) =>
                        onChange(v === 'none' ? null : (v as CourierCode))
                    }
                >
                    <SelectTrigger id={ids.id}>
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        {allowNone ? (
                            <SelectItem value="none">
                                {t('couriers.routing.none')}
                            </SelectItem>
                        ) : null}
                        {accounts.map((a) => (
                            <SelectItem key={a.courier} value={a.courier}>
                                {a.name}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            )}
        </Field>
    );

    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent size="md">
                <DialogHeader>
                    <DialogTitle>
                        {rule.id
                            ? t('couriers.routing.edit')
                            : t('couriers.routing.new')}
                    </DialogTitle>
                </DialogHeader>
                <DialogBody className="flex flex-col gap-4">
                    <Field label={t('couriers.routing.condition')}>
                        {(ids) => (
                            <Select
                                value={r.condition}
                                onValueChange={(v) =>
                                    set({
                                        condition:
                                            v as RoutingRule['condition'],
                                        params:
                                            v === 'zone'
                                                ? { zones: ['inside_dhaka'] }
                                                : v === 'success_below'
                                                  ? { rate_lt: 50 }
                                                  : {},
                                    })
                                }
                            >
                                <SelectTrigger id={ids.id}>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {CONDITIONS.map((c) => (
                                        <SelectItem key={c} value={c}>
                                            {t(
                                                `couriers.routing.conditions.${c}`,
                                            )}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        )}
                    </Field>
                    {r.condition === 'zone' ? (
                        <div className="flex flex-col gap-2">
                            {ZONES.map((z) => (
                                <Checkbox
                                    key={z}
                                    checked={(r.params.zones ?? []).includes(z)}
                                    onCheckedChange={(v) =>
                                        setP({
                                            zones: v
                                                ? [...(r.params.zones ?? []), z]
                                                : (r.params.zones ?? []).filter(
                                                      (x) => x !== z,
                                                  ),
                                        })
                                    }
                                    label={t(`couriers.zones.${z}`)}
                                />
                            ))}
                        </div>
                    ) : null}
                    {r.condition === 'district' ? (
                        <Field label={t('couriers.routing.districts')}>
                            <Input
                                value={(r.params.districts ?? []).join(', ')}
                                onChange={(e) =>
                                    setP({
                                        districts: e.target.value
                                            .split(',')
                                            .map((s) => s.trim())
                                            .filter(Boolean),
                                    })
                                }
                            />
                        </Field>
                    ) : null}
                    {r.condition === 'weight_or_value' ? (
                        <div className="grid grid-cols-2 gap-3">
                            <Field label={t('couriers.routing.weight_kg')}>
                                <Input
                                    inputMode="decimal"
                                    value={
                                        r.params.weight_grams_gt
                                            ? String(
                                                  r.params.weight_grams_gt /
                                                      1000,
                                              )
                                            : ''
                                    }
                                    onChange={(e) =>
                                        setP({
                                            weight_grams_gt:
                                                num(e.target.value) === null
                                                    ? null
                                                    : Math.round(
                                                          Number(
                                                              e.target.value,
                                                          ) * 1000,
                                                      ),
                                        })
                                    }
                                />
                            </Field>
                            <Field label={t('couriers.routing.value_taka')}>
                                <Input
                                    inputMode="numeric"
                                    value={
                                        r.params.value_minor_gt
                                            ? String(
                                                  r.params.value_minor_gt / 100,
                                              )
                                            : ''
                                    }
                                    onChange={(e) =>
                                        setP({
                                            value_minor_gt:
                                                num(e.target.value) === null
                                                    ? null
                                                    : Math.round(
                                                          Number(
                                                              e.target.value,
                                                          ) * 100,
                                                      ),
                                        })
                                    }
                                />
                            </Field>
                        </div>
                    ) : null}
                    {r.condition === 'cod_above' ? (
                        <Field label={t('couriers.routing.cod_taka')}>
                            <Input
                                inputMode="numeric"
                                value={
                                    r.params.cod_minor_gt
                                        ? String(r.params.cod_minor_gt / 100)
                                        : ''
                                }
                                onChange={(e) =>
                                    setP({
                                        cod_minor_gt:
                                            num(e.target.value) === null
                                                ? null
                                                : Math.round(
                                                      Number(e.target.value) *
                                                          100,
                                                  ),
                                    })
                                }
                            />
                        </Field>
                    ) : null}
                    {r.condition === 'success_below' ? (
                        <Field label={t('couriers.routing.rate_pct')}>
                            <Input
                                inputMode="numeric"
                                value={
                                    r.params.rate_lt
                                        ? String(r.params.rate_lt)
                                        : ''
                                }
                                onChange={(e) =>
                                    setP({ rate_lt: num(e.target.value) })
                                }
                            />
                        </Field>
                    ) : null}
                    <Field label={t('couriers.routing.action')}>
                        {(ids) => (
                            <Select
                                value={r.action}
                                onValueChange={(v) =>
                                    set({ action: v as RoutingRule['action'] })
                                }
                            >
                                <SelectTrigger id={ids.id}>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {ACTIONS.map((a) => (
                                        <SelectItem key={a} value={a}>
                                            {t(`couriers.routing.actions.${a}`)}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        )}
                    </Field>
                    {r.action === 'book' || r.action === 'advance_then_book' ? (
                        <div className="grid grid-cols-2 gap-3">
                            {courierSelect(
                                r.courier,
                                (c) => set({ courier: c }),
                                r.action !== 'book',
                                t('couriers.routing.courier'),
                            )}
                            {courierSelect(
                                r.backup_courier,
                                (c) => set({ backup_courier: c }),
                                true,
                                t('couriers.routing.backup_courier'),
                            )}
                        </div>
                    ) : null}
                </DialogBody>
                <DialogFooter>
                    <Button variant="ghost" onClick={onClose}>
                        {t('couriers.drawer.cancel')}
                    </Button>
                    <Button
                        onClick={() => onSave(r)}
                        disabled={r.action === 'book' && !r.courier}
                    >
                        {t('couriers.defaults.save')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
