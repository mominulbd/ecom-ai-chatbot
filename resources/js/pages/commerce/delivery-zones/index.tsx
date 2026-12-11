import { Head, router } from '@inertiajs/react';
import {
    AlertTriangle,
    CheckCircle2,
    GripVertical,
    MapPin,
    Pencil,
    Plus,
    Search,
    Trash2,
} from 'lucide-react';
import * as React from 'react';
import { http } from '@/components/commerce/http';
import { MoneyInput } from '@/components/commerce/money-input';
import type { CommerceSettings, Geo, Zone } from '@/components/commerce/types';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardDescription,
    CardHeader,
    CardTitle,
    CardTitles,
} from '@/components/ui/card';
import { Combobox } from '@/components/ui/combobox';
import {
    Dialog,
    DialogBody,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import {
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { t as translate, useLocale, useT } from '@/i18n';
import { formatBDT, formatNumber, toLatinDigits } from '@/lib/format';
import {
    destroy,
    reorder,
    store,
    test as testRoute,
    update,
} from '@/routes/commerce/delivery-zones';
import { settings as settingsRoute } from '@/routes/commerce/inventory';

type Wrapped<T> = { data: T } | T;
type Props = {
    zones: Wrapped<Zone[]>;
    settings: Wrapped<CommerceSettings>;
    geo: Geo;
    can: { manage: boolean };
};

type TestResult = {
    matched: boolean;
    district: string | null;
    district_label: string | null;
    thana: string | null;
    thana_label: string | null;
    area: string | null;
    area_label: string | null;
    zone: {
        id: string;
        name: string;
        charge_minor: number;
        min_days: number | null;
        max_days: number | null;
    } | null;
    ambiguous: boolean;
};

function unwrap<T>(v: Wrapped<T>): T {
    return v &&
        typeof v === 'object' &&
        !Array.isArray(v) &&
        'data' in (v as object)
        ? (v as { data: T }).data
        : (v as T);
}

function days(
    z: { min_days: number | null; max_days: number | null },
    t: ReturnType<typeof useT>,
): string {
    if (!z.min_days && !z.max_days) {
        return '—';
    }

    return z.min_days === z.max_days || !z.max_days
        ? t('commerce.zones.days_one', {
              n: formatNumber(z.min_days ?? z.max_days ?? 0),
          })
        : t('commerce.zones.days', {
              min: formatNumber(z.min_days ?? 0),
              max: formatNumber(z.max_days),
          });
}

/** Delivery zones + address tester (Figma 33:84009) and free-delivery rules (order settings 87:10104). */
export default function DeliveryZones(props: Props) {
    const t = useT();
    const settings = unwrap(props.settings);
    const [zones, setZones] = React.useState(unwrap(props.zones));
    const [editing, setEditing] = React.useState<Partial<Zone> | null>(null);
    const [dragId, setDragId] = React.useState<string | null>(null);
    const manage = props.can.manage;

    React.useEffect(() => setZones(unwrap(props.zones)), [props.zones]);

    const saveSettings = (patch: Partial<CommerceSettings>) =>
        router.patch(settingsRoute().url, patch, { preserveScroll: true });
    const toggle = (z: Zone, v: boolean) => {
        setZones((p) =>
            p.map((x) => (x.id === z.id ? { ...x, is_active: v } : x)),
        );
        router.patch(
            update(z.id).url,
            { is_active: v },
            { preserveScroll: true },
        );
    };
    const drop = (targetId: string) => {
        if (!dragId || dragId === targetId) {
            return;
        }

        const ids = zones.map((z) => z.id);
        const from = ids.indexOf(dragId);
        const to = ids.indexOf(targetId);
        ids.splice(to, 0, ids.splice(from, 1)[0]);
        setZones(ids.map((id) => zones.find((z) => z.id === id)!));
        router.post(reorder().url, { ids }, { preserveScroll: true });
        setDragId(null);
    };
    const threshold = settings.free_delivery_threshold_minor;

    return (
        <>
            <Head title={t('commerce.zones.title')} />
            <div className="flex flex-col gap-6">
                <PageHeader
                    title={t('commerce.zones.title')}
                    description={t('commerce.zones.subtitle')}
                    actions={
                        manage ? (
                            <Button
                                leadingIcon={<Plus />}
                                onClick={() =>
                                    setEditing({
                                        kind: 'area',
                                        is_active: true,
                                        areas: [],
                                        charge_minor: 10000,
                                        cod_fee_bps: 0,
                                        per_kg_minor: 0,
                                    })
                                }
                            >
                                {t('commerce.zones.new')}
                            </Button>
                        ) : null
                    }
                />

                <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
                    <div className="flex min-w-0 flex-col gap-6">
                        <Card elevation="xs" className="gap-0 p-0">
                            <CardHeader className="px-5 pt-5 pb-4">
                                <CardTitles>
                                    <CardTitle>
                                        {t('commerce.zones.list_title', {
                                            count: formatNumber(zones.length),
                                        })}
                                    </CardTitle>
                                    <CardDescription>
                                        {t('commerce.zones.list_hint')}
                                    </CardDescription>
                                </CardTitles>
                            </CardHeader>
                            {zones.length === 0 ? (
                                <EmptyState
                                    className="py-12"
                                    icon={<MapPin />}
                                    title={t('commerce.zones.empty')}
                                    description={t('commerce.zones.empty_hint')}
                                />
                            ) : (
                                <TableContainer className="rounded-none border-x-0 border-b-0 shadow-none">
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead className="w-8" />
                                                <TableHead>
                                                    {t(
                                                        'commerce.zones.col.zone',
                                                    )}
                                                </TableHead>
                                                <TableHead>
                                                    {t(
                                                        'commerce.zones.col.charge',
                                                    )}
                                                </TableHead>
                                                <TableHead className="max-md:hidden">
                                                    {t(
                                                        'commerce.zones.col.per_kg',
                                                    )}
                                                </TableHead>
                                                <TableHead className="max-md:hidden">
                                                    {t(
                                                        'commerce.zones.col.cod_fee',
                                                    )}
                                                </TableHead>
                                                <TableHead>
                                                    {t(
                                                        'commerce.zones.col.time',
                                                    )}
                                                </TableHead>
                                                <TableHead>
                                                    {t(
                                                        'commerce.zones.col.active',
                                                    )}
                                                </TableHead>
                                                {manage ? (
                                                    <TableHead className="w-20" />
                                                ) : null}
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {zones.map((z) => (
                                                <TableRow
                                                    key={z.id}
                                                    draggable={manage}
                                                    onDragStart={() =>
                                                        setDragId(z.id)
                                                    }
                                                    onDragOver={(e) =>
                                                        e.preventDefault()
                                                    }
                                                    onDrop={() => drop(z.id)}
                                                    className={
                                                        dragId === z.id
                                                            ? 'opacity-50'
                                                            : undefined
                                                    }
                                                >
                                                    <TableCell className="pe-0">
                                                        <GripVertical
                                                            className="size-4 cursor-grab text-tertiary"
                                                            aria-hidden
                                                        />
                                                    </TableCell>
                                                    <TableCell>
                                                        <div className="text-label text-primary">
                                                            {z.name}
                                                        </div>
                                                        <div className="max-w-80 text-caption text-secondary">
                                                            {z.description}
                                                        </div>
                                                    </TableCell>
                                                    <TableCell className="text-title text-primary tabular">
                                                        {formatBDT(
                                                            z.charge_minor,
                                                        )}
                                                    </TableCell>
                                                    <TableCell className="text-body-sm text-secondary tabular max-md:hidden">
                                                        +
                                                        {formatBDT(
                                                            z.per_kg_minor,
                                                        )}
                                                    </TableCell>
                                                    <TableCell className="text-body-sm text-secondary tabular max-md:hidden">
                                                        {formatNumber(
                                                            z.cod_fee_bps / 100,
                                                        )}
                                                        %
                                                    </TableCell>
                                                    <TableCell className="text-body-sm whitespace-nowrap text-secondary">
                                                        {days(z, t)}
                                                    </TableCell>
                                                    <TableCell>
                                                        <Switch
                                                            checked={
                                                                z.is_active
                                                            }
                                                            disabled={!manage}
                                                            onCheckedChange={(
                                                                v,
                                                            ) => toggle(z, v)}
                                                            aria-label={t(
                                                                'commerce.zones.col.active',
                                                            )}
                                                        />
                                                    </TableCell>
                                                    {manage ? (
                                                        <TableCell>
                                                            <div className="flex gap-1">
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        setEditing(
                                                                            z,
                                                                        )
                                                                    }
                                                                    className="flex size-8 items-center justify-center rounded-md text-secondary hover:bg-hover"
                                                                    aria-label={t(
                                                                        'core.common.edit',
                                                                    )}
                                                                >
                                                                    <Pencil className="size-4" />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        window.confirm(
                                                                            t(
                                                                                'commerce.zones.delete_confirm',
                                                                                {
                                                                                    name: z.name,
                                                                                },
                                                                            ),
                                                                        ) &&
                                                                        router.delete(
                                                                            destroy(
                                                                                z.id,
                                                                            )
                                                                                .url,
                                                                            {
                                                                                preserveScroll: true,
                                                                            },
                                                                        )
                                                                    }
                                                                    className="flex size-8 items-center justify-center rounded-md text-secondary hover:bg-hover hover:text-danger-text"
                                                                    aria-label={t(
                                                                        'core.common.delete',
                                                                    )}
                                                                >
                                                                    <Trash2 className="size-4" />
                                                                </button>
                                                            </div>
                                                        </TableCell>
                                                    ) : null}
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </TableContainer>
                            )}
                        </Card>

                        <Card elevation="xs">
                            <CardTitle>
                                {t('commerce.zones.rules_title')}
                            </CardTitle>
                            <div className="flex flex-col gap-4">
                                <div className="flex flex-wrap items-center gap-3">
                                    <Switch
                                        checked={threshold !== null}
                                        disabled={!manage}
                                        onCheckedChange={(v) =>
                                            saveSettings({
                                                free_delivery_threshold_minor: v
                                                    ? (threshold ?? 300000)
                                                    : null,
                                            })
                                        }
                                        label={
                                            threshold !== null
                                                ? t(
                                                      settings.free_delivery_inside_dhaka_only
                                                          ? 'commerce.zones.free_over_dhaka'
                                                          : 'commerce.zones.free_over_all',
                                                      {
                                                          amount: formatBDT(
                                                              threshold,
                                                          ),
                                                      },
                                                  )
                                                : t('commerce.zones.free_off')
                                        }
                                    />
                                </div>
                                {threshold !== null && manage ? (
                                    <div className="grid gap-3 ps-12 sm:grid-cols-2">
                                        <Field
                                            label={t(
                                                'commerce.zones.free_threshold',
                                            )}
                                        >
                                            <MoneyInput
                                                value={threshold}
                                                onChange={(v) =>
                                                    v !== null &&
                                                    v !== threshold &&
                                                    saveSettings({
                                                        free_delivery_threshold_minor:
                                                            v,
                                                    })
                                                }
                                            />
                                        </Field>
                                        <Field
                                            label={t(
                                                'commerce.zones.free_scope',
                                            )}
                                        >
                                            {(ids) => (
                                                <Select
                                                    value={
                                                        settings.free_delivery_inside_dhaka_only
                                                            ? 'dhaka'
                                                            : 'all'
                                                    }
                                                    onValueChange={(v) =>
                                                        saveSettings({
                                                            free_delivery_inside_dhaka_only:
                                                                v === 'dhaka',
                                                        })
                                                    }
                                                >
                                                    <SelectTrigger id={ids.id}>
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectItem value="dhaka">
                                                            {t(
                                                                'commerce.zones.scope_dhaka',
                                                            )}
                                                        </SelectItem>
                                                        <SelectItem value="all">
                                                            {t(
                                                                'commerce.zones.scope_all',
                                                            )}
                                                        </SelectItem>
                                                    </SelectContent>
                                                </Select>
                                            )}
                                        </Field>
                                    </div>
                                ) : null}
                                <Switch
                                    checked={settings.advance_for_high_risk}
                                    disabled={!manage}
                                    onCheckedChange={(v) =>
                                        saveSettings({
                                            advance_for_high_risk: v,
                                        })
                                    }
                                    label={t(
                                        'commerce.zones.advance_high_risk',
                                    )}
                                />
                            </div>
                        </Card>
                    </div>

                    <AddressTester />
                </div>
            </div>

            {editing ? (
                <ZoneDialog
                    zone={editing}
                    geo={props.geo}
                    onClose={() => setEditing(null)}
                />
            ) : null}
        </>
    );
}

function AddressTester() {
    const t = useT();
    const [address, setAddress] = React.useState('');
    const [result, setResult] = React.useState<TestResult | null>(null);
    const [loading, setLoading] = React.useState(false);
    const [error, setError] = React.useState<string | null>(null);

    const run = () => {
        if (address.trim() === '') {
            return;
        }

        setLoading(true);
        setError(null);
        http<TestResult>(testRoute().url, { body: { address } })
            .then(setResult)
            .catch((e: Error) => setError(e.message))
            .finally(() => setLoading(false));
    };

    return (
        <Card elevation="xs" className="h-fit">
            <CardTitles>
                <CardTitle>{t('commerce.zones.tester_title')}</CardTitle>
                <CardDescription>
                    {t('commerce.zones.tester_hint')}
                </CardDescription>
            </CardTitles>
            <Field label={t('commerce.zones.tester_label')} error={error}>
                <Textarea
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    rows={3}
                    maxLength={500}
                    placeholder={t('commerce.zones.tester_placeholder')}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                            run();
                        }
                    }}
                />
            </Field>
            <Button
                block
                leadingIcon={<Search />}
                loading={loading}
                onClick={run}
                disabled={address.trim() === ''}
            >
                {t('commerce.zones.tester_run')}
            </Button>
            {result ? (
                result.matched && result.zone ? (
                    <div className="flex flex-col gap-2 rounded-md bg-success-subtle p-4 text-success-text">
                        <div className="flex items-center gap-2 text-title">
                            <CheckCircle2 className="size-5" />
                            {t('commerce.zones.matched', {
                                zone: result.zone.name,
                            })}
                        </div>
                        <dl className="flex flex-col gap-1.5 text-body-sm">
                            <ResultRow
                                label={t('commerce.orders.district')}
                                value={result.district_label}
                            />
                            <ResultRow
                                label={t('commerce.orders.thana')}
                                value={result.thana_label}
                            />
                            {result.area && result.area !== result.thana ? (
                                <ResultRow
                                    label={t('commerce.zones.area')}
                                    value={result.area_label}
                                />
                            ) : null}
                            <ResultRow
                                label={t('commerce.orders.delivery_charge')}
                                value={formatBDT(result.zone.charge_minor)}
                            />
                            <ResultRow
                                label={t('commerce.zones.eta')}
                                value={days(result.zone, t)}
                            />
                        </dl>
                    </div>
                ) : (
                    <div className="rounded-md bg-danger-subtle p-4 text-body-sm text-danger-text">
                        {t('commerce.zones.not_matched')}
                    </div>
                )
            ) : null}
            <div className="flex items-start gap-2 rounded-md bg-warning-subtle px-3 py-2 text-caption text-warning-text">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                {result?.ambiguous
                    ? t('commerce.zones.ambiguous_now')
                    : t('commerce.zones.ambiguous_hint')}
            </div>
        </Card>
    );
}

function ResultRow({
    label,
    value,
}: {
    label: string;
    value: React.ReactNode;
}) {
    return (
        <div className="flex justify-between gap-3">
            <dt className="opacity-80">{label}</dt>
            <dd>{value ?? '—'}</dd>
        </div>
    );
}

function ZoneDialog({
    zone,
    geo,
    onClose,
}: {
    zone: Partial<Zone>;
    geo: Geo;
    onClose: () => void;
}) {
    const t = useT();
    const locale = useLocale();
    const [form, setForm] = React.useState<Partial<Zone>>(zone);
    const [errors, setErrors] = React.useState<Record<string, string>>({});
    const [saving, setSaving] = React.useState(false);
    const set = <K extends keyof Zone>(k: K, v: Zone[K]) =>
        setForm((f) => ({ ...f, [k]: v }));
    const areaOptions = geo.areas.map((a) => ({
        value: a.value,
        label: locale === 'bn' ? a.bn : a.en,
    }));
    const districtOptions = geo.districts.map((d) => ({
        value: d.value,
        label: locale === 'bn' ? d.bn : d.en,
    }));
    const [areaPick, setAreaPick] = React.useState<string | null>(null);

    const submit = () => {
        setSaving(true);
        const payload = {
            kind: form.kind,
            district: form.kind === 'district' ? form.district : null,
            name: form.name,
            description: form.description || null,
            areas: form.kind === 'area' ? (form.areas ?? []) : [],
            charge_minor: form.charge_minor ?? 0,
            per_kg_minor: form.per_kg_minor ?? 0,
            cod_fee_bps: form.cod_fee_bps ?? 0,
            min_days: form.min_days ?? null,
            max_days: form.max_days ?? null,
            is_active: form.is_active ?? true,
        };
        const opts = {
            preserveScroll: true,
            onSuccess: onClose,
            onError: (e: Record<string, string>) => setErrors(e),
            onFinish: () => setSaving(false),
        };

        if (zone.id) {
            router.patch(update(zone.id).url, payload, opts);
        } else {
            router.post(store().url, payload, opts);
        }
    };
    const int = (v: string) =>
        v.trim() === '' ? null : Number(toLatinDigits(v).replace(/\D/g, ''));

    return (
        <Dialog open onOpenChange={(v) => !v && onClose()}>
            <DialogContent className="sm:max-w-[560px]">
                <DialogHeader>
                    <DialogTitle>
                        {zone.id
                            ? t('commerce.zones.edit')
                            : t('commerce.zones.new')}
                    </DialogTitle>
                </DialogHeader>
                <DialogBody className="grid gap-4 sm:grid-cols-2">
                    <Field
                        label={t('commerce.zones.name')}
                        required
                        error={errors.name}
                        className="sm:col-span-2"
                    >
                        <Input
                            value={form.name ?? ''}
                            onChange={(e) => set('name', e.target.value)}
                        />
                    </Field>
                    <Field
                        label={t('commerce.zones.kind_label')}
                        error={errors.kind}
                    >
                        {(ids) => (
                            <Select
                                value={form.kind}
                                onValueChange={(v) =>
                                    set('kind', v as Zone['kind'])
                                }
                            >
                                <SelectTrigger id={ids.id}>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {(
                                        [
                                            'inside_dhaka',
                                            'outside_dhaka',
                                            'district',
                                            'area',
                                        ] as const
                                    ).map((k) => (
                                        <SelectItem key={k} value={k}>
                                            {t(`commerce.zones.kind.${k}`)}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        )}
                    </Field>
                    {form.kind === 'district' ? (
                        <Field
                            label={t('commerce.orders.district')}
                            required
                            error={errors.district}
                        >
                            {(ids) => (
                                <Combobox
                                    {...ids}
                                    options={districtOptions}
                                    value={form.district ?? null}
                                    onValueChange={(v) => set('district', v)}
                                    searchPlaceholder={t('core.common.search')}
                                />
                            )}
                        </Field>
                    ) : (
                        <div className="max-sm:hidden" />
                    )}
                    {form.kind === 'area' ? (
                        <Field
                            label={t('commerce.zones.areas')}
                            error={errors.areas}
                            className="sm:col-span-2"
                        >
                            {() => (
                                <div className="flex flex-col gap-2">
                                    <Combobox
                                        options={areaOptions.filter(
                                            (o) =>
                                                !(form.areas ?? []).includes(
                                                    o.value,
                                                ),
                                        )}
                                        value={areaPick}
                                        onValueChange={(v) => {
                                            if (v) {
                                                set('areas', [
                                                    ...(form.areas ?? []),
                                                    v,
                                                ]);
                                            }
                                            setAreaPick(null);
                                        }}
                                        placeholder={t(
                                            'commerce.zones.add_area',
                                        )}
                                        searchPlaceholder={t(
                                            'core.common.search',
                                        )}
                                    />
                                    <div className="flex flex-wrap gap-1.5">
                                        {(form.areas ?? []).map((a) => (
                                            <span
                                                key={a}
                                                className="inline-flex h-6 items-center gap-1 rounded-full bg-subtle ps-2 pe-1 text-label-sm text-secondary"
                                            >
                                                {areaOptions.find(
                                                    (o) => o.value === a,
                                                )?.label ?? a}
                                                <button
                                                    type="button"
                                                    className="rounded-full px-1 hover:bg-hover"
                                                    aria-label={t(
                                                        'core.common.remove',
                                                    )}
                                                    onClick={() =>
                                                        set(
                                                            'areas',
                                                            (
                                                                form.areas ?? []
                                                            ).filter(
                                                                (x) => x !== a,
                                                            ),
                                                        )
                                                    }
                                                >
                                                    ×
                                                </button>
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </Field>
                    ) : null}
                    <Field
                        label={t('commerce.zones.description')}
                        error={errors.description}
                        className="sm:col-span-2"
                    >
                        <Input
                            value={form.description ?? ''}
                            onChange={(e) => set('description', e.target.value)}
                        />
                    </Field>
                    <Field
                        label={t('commerce.zones.col.charge')}
                        required
                        error={errors.charge_minor}
                    >
                        <MoneyInput
                            value={form.charge_minor ?? null}
                            onChange={(v) => set('charge_minor', v ?? 0)}
                        />
                    </Field>
                    <Field
                        label={t('commerce.zones.col.per_kg')}
                        error={errors.per_kg_minor}
                    >
                        <MoneyInput
                            value={form.per_kg_minor ?? null}
                            onChange={(v) => set('per_kg_minor', v ?? 0)}
                        />
                    </Field>
                    <Field
                        label={t('commerce.zones.min_days')}
                        error={errors.min_days}
                    >
                        <Input
                            inputMode="numeric"
                            value={form.min_days ?? ''}
                            onChange={(e) =>
                                set('min_days', int(e.target.value))
                            }
                        />
                    </Field>
                    <Field
                        label={t('commerce.zones.max_days')}
                        error={errors.max_days}
                    >
                        <Input
                            inputMode="numeric"
                            value={form.max_days ?? ''}
                            onChange={(e) =>
                                set('max_days', int(e.target.value))
                            }
                        />
                    </Field>
                    <Field
                        label={t('commerce.zones.col.cod_fee')}
                        error={errors.cod_fee_bps}
                    >
                        <Input
                            inputMode="decimal"
                            trailing="%"
                            value={(form.cod_fee_bps ?? 0) / 100}
                            onChange={(e) =>
                                set(
                                    'cod_fee_bps',
                                    Math.round(
                                        Number(
                                            toLatinDigits(e.target.value) || 0,
                                        ) * 100,
                                    ),
                                )
                            }
                        />
                    </Field>
                </DialogBody>
                <DialogFooter>
                    <Button variant="secondary" onClick={onClose}>
                        {t('core.common.cancel')}
                    </Button>
                    <Button loading={saving} onClick={submit}>
                        {t('core.common.save')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

DeliveryZones.layout = () => ({
    breadcrumbs: [
        { label: translate('commerce.nav.orders_products') },
        { label: translate('commerce.nav.orders'), href: '/orders' },
        { label: translate('commerce.zones.title') },
    ],
    content: 'wide',
});
