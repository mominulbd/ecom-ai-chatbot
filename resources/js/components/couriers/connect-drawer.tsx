import {
    ArrowLeft,
    Check,
    CheckCircle2,
    Info,
    PlayCircle,
    XCircle,
    Zap,
} from 'lucide-react';
import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Field } from '@/components/ui/field';
import { Input, PasswordInput } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import {
    Sheet,
    SheetBody,
    SheetContent,
    SheetDescription,
    SheetFooter,
    SheetHeader,
    SheetTitle,
} from '@/components/ui/sheet';
import { Stepper } from '@/components/ui/stepper';
import type { StepItem } from '@/components/ui/stepper';
import { Switch } from '@/components/ui/switch';
import { toast } from '@/components/ui/toaster';
import { useT } from '@/i18n';
import { formatBDT, localizeDigits } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
    store as storeRoute,
    test as testRoute,
    update as updateRoute,
} from '@/routes/couriers/accounts';
import { courierFetch, CourierApiError } from './api';
import { CourierLogo } from './courier-logo';
import type {
    CourierAccount,
    CourierCode,
    CourierRate,
    CouriersOverview,
    Zone,
} from './types';

/** Credential fields per courier (mirrors App\Actions\Couriers\ConnectCourier::CREDENTIALS). */
export const CREDENTIAL_FIELDS: Record<
    string,
    { key: string; secret?: boolean; optional?: boolean }[]
> = {
    steadfast: [{ key: 'api_key' }, { key: 'secret_key', secret: true }],
    pathao: [
        { key: 'client_id' },
        { key: 'client_secret', secret: true },
        { key: 'username' },
        { key: 'password', secret: true },
    ],
    redx: [{ key: 'access_token', secret: true }],
    carrybee: [
        { key: 'client_id' },
        { key: 'client_secret', secret: true },
        { key: 'client_context', optional: true },
    ],
    paperfly: [
        { key: 'username' },
        { key: 'password', secret: true },
        { key: 'api_key', secret: true },
    ],
    bdcourier: [{ key: 'api_key', secret: true }],
    own_rider: [],
};

const ZONES: Zone[] = ['inside_dhaka', 'sub_area', 'outside_dhaka'];
const UNVERIFIED: CourierCode[] = ['carrybee', 'paperfly'];

type Props = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    courier: CourierCode | null;
    name: string;
    /** Existing connection: edit (settings) or reconnect. */
    account?: CourierAccount | null;
    mode?: 'connect' | 'edit';
    overview: CouriersOverview;
    onSaved: () => void;
};

/**
 * Connect / edit a courier — the CarryBee stepper pattern (Figma 91:10664 / 91:11066) reused for every courier:
 * 1 credentials → 2 store & pickup → 3 test & zones. BDCourier and the own-rider option use a single step.
 */
export function ConnectCourierDrawer({
    open,
    onOpenChange,
    courier,
    name,
    account,
    mode = 'connect',
    overview,
    onSaved,
}: Props) {
    const t = useT();
    const [step, setStep] = React.useState(0);
    const [creds, setCreds] = React.useState<Record<string, string>>({});
    const [errors, setErrors] = React.useState<Record<string, string[]>>({});
    const [connected, setConnected] = React.useState<CourierAccount | null>(
        null,
    );
    const [testError, setTestError] = React.useState<string | null>(null);
    const [busy, setBusy] = React.useState(false);
    const [storeId, setStoreId] = React.useState('');
    const [usage, setUsage] = React.useState('');
    const [zones, setZones] = React.useState<Zone[]>([]);
    const [backup, setBackup] = React.useState(false);
    const [codSync, setCodSync] = React.useState(false);
    const [isDefault, setIsDefault] = React.useState(false);
    const [webhookSecret, setWebhookSecret] = React.useState<string | null>(
        null,
    );

    const fields = courier ? (CREDENTIAL_FIELDS[courier] ?? []) : [];
    const simple = courier === 'bdcourier' || courier === 'own_rider';
    const isEdit = mode === 'edit' && !!account;
    const current = connected ?? account ?? null;

    React.useEffect(() => {
        if (!open) {
            return;
        }
        setStep(isEdit ? 2 : 0);
        setCreds({});
        setErrors({});
        setTestError(null);
        setConnected(null);
        setWebhookSecret(null);
        setStoreId(account?.store_id ?? '');
        setUsage(account?.usage_label ?? '');
        setZones(account?.zones ?? []);
        setBackup(account?.is_backup ?? false);
        setCodSync(account?.cod_sync ?? false);
        setIsDefault(account?.is_default ?? overview.accounts.length === 0);
    }, [open, account, isEdit, overview.accounts.length]);

    if (!courier) {
        return null;
    }

    const connect = async (): Promise<CourierAccount | null> => {
        setBusy(true);
        setErrors({});
        setTestError(null);
        try {
            const res = await courierFetch<{
                data: CourierAccount;
                meta: { webhook_secret: string | null };
            }>(storeRoute.url(), {
                method: 'POST',
                body: {
                    courier,
                    ...creds,
                    store_id: storeId || undefined,
                    usage_label: usage || undefined,
                },
            });
            setConnected(res.data);
            setWebhookSecret(res.meta.webhook_secret);
            if (!storeId && res.data.store_id) {
                setStoreId(res.data.store_id);
            }

            return res.data;
        } catch (e) {
            if (e instanceof CourierApiError) {
                setErrors(e.errors);
                setTestError(e.message);
            }

            return null;
        } finally {
            setBusy(false);
        }
    };

    const retest = async () => {
        if (!current) {
            return;
        }
        setBusy(true);
        try {
            const res = await courierFetch<{ data: CourierAccount }>(
                testRoute.url(current.id),
                { method: 'POST', body: {} },
            );
            setConnected(res.data);
            setTestError(
                res.data.last_test?.ok
                    ? null
                    : (res.data.last_test?.error ?? null),
            );
        } finally {
            setBusy(false);
        }
    };

    const save = async () => {
        let acc = current;
        const credsGiven = Object.values(creds).some((v) => v.trim() !== '');
        if (!acc || (isEdit && credsGiven) || (simple && !connected)) {
            acc = await connect();
            if (!acc) {
                return;
            }
        }
        if (courier === 'bdcourier') {
            toast.success(
                t('couriers.drawer.connected_toast', { courier: name }),
            );
            onOpenChange(false);
            onSaved();

            return;
        }
        setBusy(true);
        try {
            const store = acc.stores.find((s) => s.id === storeId);
            await courierFetch(updateRoute.url(acc.id), {
                method: 'PATCH',
                body: {
                    store_id: storeId || null,
                    store_name: store?.name ?? acc.store_name,
                    usage_label: usage || null,
                    zones,
                    is_backup: backup,
                    cod_sync: codSync,
                    is_default: isDefault,
                },
            });
            toast.success(
                t('couriers.drawer.connected_toast', { courier: name }),
            );
            onOpenChange(false);
            onSaved();
        } catch (e) {
            if (e instanceof CourierApiError) {
                setErrors(e.errors);
                toast.error(e.message);
            }
        } finally {
            setBusy(false);
        }
    };

    const next = async () => {
        if (step === 0) {
            const acc = await connect();
            if (acc) {
                setStep(1);
            }
        } else if (step === 1) {
            setStep(2);
        }
    };

    const steps: StepItem[] = (['credentials', 'store', 'test'] as const).map(
        (k, i) => ({
            title: t(`couriers.drawer.step.${k}`),
            status: i < step ? 'complete' : i === step ? 'current' : 'upcoming',
        }),
    );

    const rates = overview.rates.filter((r) => r.courier === courier);
    const cheapestByZone = (zone: Zone): CourierRate | undefined =>
        overview.rates
            .filter((r) => r.zone === zone)
            .sort((a, b) => a.charge_minor - b.charge_minor)[0];
    const zoneOwner = (zone: Zone) =>
        overview.accounts.find(
            (a) => a.courier !== courier && a.zones.includes(zone),
        );

    const credentialFields = (
        <div className="flex flex-col gap-3">
            {UNVERIFIED.includes(courier) && !isEdit ? (
                <p className="flex items-start gap-2 rounded-md bg-warning-subtle px-3 py-2 text-caption text-warning-text">
                    <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                    {t('couriers.drawer.unverified')}
                </p>
            ) : null}
            {fields.map((f) => (
                <Field
                    key={f.key}
                    label={t(`couriers.drawer.fields.${f.key}`)}
                    required={!f.optional && !isEdit}
                    hint={
                        isEdit && f.secret
                            ? t('couriers.drawer.keep_secret')
                            : undefined
                    }
                    error={errors[f.key]?.[0]}
                >
                    {f.secret ? (
                        <PasswordInput
                            value={creds[f.key] ?? ''}
                            onChange={(e) =>
                                setCreds((c) => ({
                                    ...c,
                                    [f.key]: e.target.value,
                                }))
                            }
                            autoComplete="off"
                            className="font-mono"
                        />
                    ) : (
                        <Input
                            value={creds[f.key] ?? ''}
                            onChange={(e) =>
                                setCreds((c) => ({
                                    ...c,
                                    [f.key]: e.target.value,
                                }))
                            }
                            autoComplete="off"
                            placeholder={
                                isEdit && f.key.endsWith('id')
                                    ? (account?.key_hint ?? '')
                                    : undefined
                            }
                            className="font-mono"
                        />
                    )}
                </Field>
            ))}
            <p className="flex items-center gap-2 text-caption text-secondary">
                <PlayCircle
                    className="size-4 shrink-0 text-brand-text"
                    aria-hidden
                />
                {t('couriers.drawer.where_line', {
                    where: t(`couriers.drawer.where.${courier}`),
                })}
            </p>
        </div>
    );

    const verifiedCard = current ? (
        <div className="flex flex-col gap-2 rounded-md border border-default p-3">
            <div className="flex items-center gap-2">
                <CheckCircle2
                    className="size-4 text-success-text"
                    aria-hidden
                />
                <span className="flex-1 text-label text-primary">
                    {t('couriers.drawer.verified')}
                </span>
                {!isEdit ? (
                    <Button variant="link" size="xs" onClick={() => setStep(0)}>
                        {t('couriers.drawer.edit')}
                    </Button>
                ) : null}
            </div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-caption">
                {current.key_hint ? (
                    <>
                        <dt className="text-tertiary">
                            {t(
                                `couriers.drawer.fields.${fields[0]?.key ?? 'api_key'}`,
                            )}
                        </dt>
                        <dd className="font-mono text-secondary">
                            {current.key_hint}
                        </dd>
                    </>
                ) : null}
                {current.store_id ? (
                    <>
                        <dt className="text-tertiary">
                            {t('couriers.drawer.fields.store_id')}
                        </dt>
                        <dd className="font-mono text-secondary">
                            {current.store_id}
                        </dd>
                    </>
                ) : null}
            </dl>
        </div>
    ) : null;

    const storeStep = (
        <div className="flex flex-col gap-4">
            {verifiedCard}
            {current?.stores.length ? (
                <Field
                    label={t('couriers.drawer.store')}
                    hint={t('couriers.drawer.store_hint', {
                        courier: name,
                        count: current.stores.length,
                    })}
                    error={errors.store_id?.[0]}
                >
                    {(ids) => (
                        <Select value={storeId} onValueChange={setStoreId}>
                            <SelectTrigger id={ids.id}>
                                <SelectValue
                                    placeholder={t('couriers.drawer.store')}
                                />
                            </SelectTrigger>
                            <SelectContent>
                                {current.stores.map((s) => (
                                    <SelectItem key={s.id} value={s.id}>
                                        {s.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    )}
                </Field>
            ) : (
                <Field
                    label={t('couriers.drawer.fields.store_id')}
                    hint={t('couriers.drawer.store_manual')}
                    error={errors.store_id?.[0]}
                >
                    <Input
                        value={storeId}
                        onChange={(e) => setStoreId(e.target.value)}
                        className="font-mono"
                    />
                </Field>
            )}
            <Field label={t('couriers.drawer.usage_label')}>
                <Input
                    value={usage}
                    onChange={(e) => setUsage(e.target.value)}
                    placeholder={t('couriers.drawer.usage_placeholder')}
                    maxLength={120}
                />
            </Field>
        </div>
    );

    const lt = current?.last_test;
    const testBox = lt ? (
        lt.ok ? (
            <div className="flex items-start gap-2 rounded-md bg-success-subtle p-3">
                <CheckCircle2
                    className="mt-0.5 size-4 shrink-0 text-success-text"
                    aria-hidden
                />
                <div className="min-w-0">
                    <p className="text-label text-success-text">
                        {t('couriers.drawer.test_ok', { courier: name })}
                    </p>
                    <p className="text-caption text-secondary">
                        {[
                            current?.store_name
                                ? t('couriers.card.store', {
                                      name: current.store_name,
                                  })
                                : null,
                            current?.balance_minor !== null &&
                            current?.balance_minor !== undefined
                                ? t('couriers.card.balance', {
                                      amount: formatBDT(current.balance_minor),
                                  })
                                : null,
                            rates.length
                                ? rates
                                      .map(
                                          (r) =>
                                              `${t(`couriers.zones.${r.zone}`)} ${formatBDT(r.charge_minor)}`,
                                      )
                                      .join(', ')
                                : null,
                            lt.latency_ms !== null
                                ? `${localizeDigits(lt.latency_ms)} ms`
                                : null,
                        ]
                            .filter(Boolean)
                            .join(' · ')}
                    </p>
                </div>
            </div>
        ) : (
            <div className="flex items-start gap-2 rounded-md bg-danger-subtle p-3">
                <XCircle
                    className="mt-0.5 size-4 shrink-0 text-danger-text"
                    aria-hidden
                />
                <p className="text-label text-danger-text">
                    {t('couriers.drawer.test_failed', {
                        error: lt.error ?? '',
                    })}
                </p>
            </div>
        )
    ) : null;

    const zonesStep = (
        <div className="flex flex-col gap-4">
            {testBox}
            {isEdit && courier !== 'bdcourier' ? storeStep : null}
            {current ? (
                <Button
                    variant="ghost"
                    size="sm"
                    className="self-start"
                    leadingIcon={<Zap />}
                    loading={busy}
                    onClick={retest}
                >
                    {t('couriers.drawer.run_test')}
                </Button>
            ) : null}
            {courier !== 'own_rider' ? (
                <fieldset className="flex flex-col gap-2">
                    <legend className="mb-2 text-label text-primary">
                        {t('couriers.drawer.zones_title', { courier: name })}
                    </legend>
                    {ZONES.map((z) => {
                        const checked = zones.includes(z);
                        const cheapest = cheapestByZone(z);
                        const owner = zoneOwner(z);
                        const hint = owner
                            ? t('couriers.drawer.zone_now', {
                                  courier: owner.name,
                              })
                            : cheapest?.courier === courier
                              ? t('couriers.drawer.zone_cheapest', {
                                    amount: formatBDT(cheapest.charge_minor),
                                })
                              : undefined;

                        return (
                            <div
                                key={z}
                                className={cn(
                                    'rounded-md border px-3 py-2.5',
                                    checked
                                        ? 'border-brand bg-brand-subtle'
                                        : 'border-default',
                                )}
                            >
                                <Checkbox
                                    checked={checked}
                                    onCheckedChange={(v) =>
                                        setZones((zs) =>
                                            v
                                                ? [...zs, z]
                                                : zs.filter((x) => x !== z),
                                        )
                                    }
                                    label={
                                        z === 'sub_area'
                                            ? `${t('couriers.zones.sub_area')} (${t('couriers.zones.sub_area_hint')})`
                                            : t(`couriers.zones.${z}`)
                                    }
                                    description={hint}
                                />
                            </div>
                        );
                    })}
                    {zones.length ? (
                        <p className="flex items-start gap-2 text-caption text-secondary">
                            <Info
                                className="mt-0.5 size-3.5 shrink-0 text-info-text"
                                aria-hidden
                            />
                            {t('couriers.drawer.zones_note', { courier: name })}
                        </p>
                    ) : null}
                </fieldset>
            ) : null}
            <div className="flex flex-col gap-3 border-t border-default pt-4">
                <Switch
                    labelPosition="start"
                    checked={isDefault}
                    onCheckedChange={setIsDefault}
                    label={t('couriers.drawer.default')}
                    description={t('couriers.drawer.default_hint')}
                />
                <Switch
                    labelPosition="start"
                    checked={backup}
                    onCheckedChange={setBackup}
                    label={t('couriers.drawer.backup')}
                    description={t('couriers.drawer.backup_hint', {
                        courier: name,
                    })}
                />
                {courier !== 'own_rider' ? (
                    <Switch
                        labelPosition="start"
                        checked={codSync}
                        onCheckedChange={setCodSync}
                        label={t('couriers.drawer.cod_sync')}
                        description={t('couriers.drawer.cod_sync_hint')}
                    />
                ) : null}
            </div>
            {current?.webhook_url && courier !== 'own_rider' ? (
                <Field
                    label={t('couriers.drawer.webhook')}
                    hint={t('couriers.drawer.webhook_hint')}
                >
                    <Input
                        readOnly
                        className="font-mono text-body-sm"
                        value={
                            webhookSecret
                                ? `${current.webhook_url}?token=${webhookSecret}`
                                : current.webhook_url
                        }
                        onFocus={(e) => e.currentTarget.select()}
                    />
                </Field>
            ) : null}
            {isEdit ? (
                <div className="flex flex-col gap-3 border-t border-default pt-4">
                    {credentialFields}
                </div>
            ) : null}
        </div>
    );

    const body = simple ? (
        <div className="flex flex-col gap-4">
            {credentialFields}
            {testError ? (
                <p className="rounded-md bg-danger-subtle px-3 py-2 text-body-sm text-danger-text">
                    {testError}
                </p>
            ) : null}
        </div>
    ) : step === 0 ? (
        <div className="flex flex-col gap-4">
            {credentialFields}
            {testError ? (
                <p className="rounded-md bg-danger-subtle px-3 py-2 text-body-sm text-danger-text">
                    {testError}
                </p>
            ) : null}
        </div>
    ) : step === 1 ? (
        storeStep
    ) : (
        zonesStep
    );

    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            <SheetContent
                width="md"
                className="sm:max-w-[520px]"
                closeLabel={t('couriers.drawer.cancel')}
            >
                <SheetHeader>
                    <div className="flex items-center gap-3">
                        <CourierLogo courier={courier} name={name} size="lg" />
                        <div className="min-w-0">
                            <SheetTitle>
                                {isEdit
                                    ? t('couriers.drawer.edit_title', {
                                          courier: name,
                                      })
                                    : t('couriers.drawer.connect_title', {
                                          courier: name,
                                      })}
                            </SheetTitle>
                            <SheetDescription>
                                {simple || isEdit
                                    ? t(`couriers.drawer.where.${courier}`)
                                    : t('couriers.drawer.steps_meta')}
                            </SheetDescription>
                        </div>
                    </div>
                </SheetHeader>
                <SheetBody className="flex flex-col gap-5">
                    {!simple && !isEdit ? (
                        <Stepper
                            steps={steps}
                            formatNumber={(n) => localizeDigits(n)}
                        />
                    ) : null}
                    {body}
                </SheetBody>
                <SheetFooter className="flex items-center gap-2">
                    {!simple && !isEdit && step > 0 ? (
                        <Button
                            variant="ghost"
                            leadingIcon={<ArrowLeft />}
                            onClick={() => setStep((s) => s - 1)}
                        >
                            {t('couriers.drawer.prev')}
                        </Button>
                    ) : null}
                    <span className="flex-1" />
                    <Button variant="ghost" onClick={() => onOpenChange(false)}>
                        {t('couriers.drawer.cancel')}
                    </Button>
                    {!simple && !isEdit && step < 2 ? (
                        <Button loading={busy} onClick={next}>
                            {step === 0
                                ? t('couriers.drawer.run_test')
                                : t('couriers.drawer.next')}
                        </Button>
                    ) : (
                        <Button
                            loading={busy}
                            leadingIcon={<Check />}
                            onClick={save}
                        >
                            {isEdit
                                ? t('couriers.drawer.save_settings')
                                : t('couriers.drawer.save')}
                        </Button>
                    )}
                </SheetFooter>
            </SheetContent>
        </Sheet>
    );
}
