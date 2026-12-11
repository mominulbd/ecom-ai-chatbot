import { Head, router, useForm } from '@inertiajs/react';
import { Plus, Sparkles } from 'lucide-react';
import * as React from 'react';
import type {
    PaymentMethodKey,
    PaymentSettings,
} from '@/components/billing/types';
import { BRAND_LOGOS } from '@/components/billing/ui';
import { Badge } from '@/components/ui/badge';
import type { BadgeTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Dialog,
    DialogBody,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    DropdownMenu,
    DropdownMenuCheckboxItem,
    DropdownMenuContent,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Field } from '@/components/ui/field';
import { Input, PasswordInput } from '@/components/ui/input';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { translateKey, useT } from '@/i18n';
import { formatBDT, localizeDigits } from '@/lib/format';
import { cn } from '@/lib/utils';
import AppLayout from '@/layouts/app-layout';
import SettingsLayout from '@/layouts/settings/layout';
import { update as settingsUpdate } from '@/routes/billing/payment-methods';
import { index as settingsHome } from '@/routes/workspace/settings';

type Props = {
    settings: PaymentSettings;
    delivery_charge_minor: number;
    nagad_requests: number;
};

const ORDER: PaymentMethodKey[] = [
    'cod',
    'bkash',
    'nagad',
    'rocket',
    'bank',
    'card',
];

/** Settings › Payment methods — Figma 87:9615: accepted methods, advance rule, AI preview, verification. Saves each change. */
export default function PaymentMethods({
    settings,
    delivery_charge_minor,
}: Props) {
    const t = useT();
    const [connecting, setConnecting] = React.useState<PaymentMethodKey | null>(
        null,
    );
    const rules = settings.rules;

    const save = (data: Record<string, unknown>) =>
        router.patch(settingsUpdate.url(), data as never, {
            preserveScroll: true,
            preserveState: true,
        });
    const setRule = (key: keyof PaymentSettings['rules'], value: unknown) =>
        save({ rules: { [key]: value } });
    const nagadOn =
        settings.methods.nagad.enabled && settings.methods.nagad.connected;
    const advance =
        rules.advance_amount === 'delivery_charge'
            ? delivery_charge_minor
            : rules.advance_amount === 'percent_10'
              ? 332000 / 10
              : 332000;

    return (
        <div className="flex flex-col gap-6">
            <Head title={t('billing.payment_methods.title')} />
            <header className="flex flex-col gap-1">
                <h1 className="text-h2 text-primary sm:text-h1">
                    {t('billing.payment_methods.title')}
                </h1>
                <p className="text-body text-secondary">
                    {t('billing.payment_methods.description')}
                </p>
            </header>

            <Card className="gap-0 p-0">
                <div className="flex flex-col gap-0.5 border-b border-subtle px-4 py-4">
                    <h2 className="text-title text-primary">
                        {t('billing.payment_methods.accepted')}
                    </h2>
                    <p className="text-caption text-secondary">
                        {t('billing.payment_methods.accepted_note')}
                    </p>
                </div>
                <ul className="flex flex-col divide-y divide-subtle px-4">
                    {ORDER.map((key) => (
                        <MethodRow
                            key={key}
                            methodKey={key}
                            settings={settings}
                            onToggle={(enabled) =>
                                save({ methods: { [key]: { enabled } } })
                            }
                            onConnect={() => setConnecting(key)}
                        />
                    ))}
                </ul>
            </Card>

            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
                <Card className="gap-4">
                    <div className="flex flex-col gap-0.5">
                        <h2 className="text-title text-primary">
                            {t('billing.payment_methods.advance_title')}
                        </h2>
                        <p className="text-caption text-secondary">
                            {t('billing.payment_methods.advance_note')}
                        </p>
                    </div>
                    <RadioGroup
                        value={rules.advance_mode}
                        onValueChange={(v) => setRule('advance_mode', v)}
                        aria-label={t('billing.payment_methods.advance_title')}
                    >
                        {(['never', 'outside_dhaka', 'all'] as const).map(
                            (m) => (
                                <RadioGroupItem
                                    key={m}
                                    value={m}
                                    label={t(
                                        `billing.payment_methods.advance_modes.${m}`,
                                    )}
                                />
                            ),
                        )}
                    </RadioGroup>
                    <label className="flex items-center gap-2 text-body-sm text-primary">
                        <Checkbox
                            checked={rules.fraud_threshold_enabled}
                            onCheckedChange={(c) =>
                                setRule('fraud_threshold_enabled', c === true)
                            }
                        />
                        {t('billing.payment_methods.fraud_rule', {
                            percent: rules.fraud_threshold,
                        })}
                    </label>
                    <Field label={t('billing.payment_methods.amount_label')}>
                        <Select
                            value={rules.advance_amount}
                            onValueChange={(v) => setRule('advance_amount', v)}
                        >
                            <SelectTrigger>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {(
                                    [
                                        'delivery_charge',
                                        'percent_10',
                                        'full',
                                    ] as const
                                ).map((a) => (
                                    <SelectItem key={a} value={a}>
                                        {t(
                                            `billing.payment_methods.amounts.${a}`,
                                            {
                                                amount: formatBDT(
                                                    delivery_charge_minor,
                                                ),
                                            },
                                        )}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </Field>
                </Card>

                <Card className="gap-3 border-accent-subtle bg-accent-subtle/40">
                    <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-col gap-0.5">
                            <h2 className="text-title text-primary">
                                {t('billing.payment_methods.preview_title')}
                            </h2>
                            <p className="text-caption text-secondary">
                                {t('billing.payment_methods.preview_sub')}
                            </p>
                        </div>
                        <Badge tone="ai" size="sm" icon={<Sparkles />}>
                            AI
                        </Badge>
                    </div>
                    <div className="flex flex-col gap-3 rounded-lg border border-default bg-surface p-3">
                        <p className="text-body-sm text-primary">
                            {t('billing.payment_methods.preview_message', {
                                charge: formatBDT(advance),
                                rest: formatBDT(Math.max(0, 332000 - advance)),
                            })}
                        </p>
                        <div
                            className={cn(
                                'grid gap-2',
                                nagadOn ? 'grid-cols-2' : 'grid-cols-1',
                            )}
                        >
                            <span className="rounded-md border border-brand px-3 py-1.5 text-center text-label-sm text-brand-text">
                                {t('billing.payment_methods.preview_bkash')}
                            </span>
                            {nagadOn ? (
                                <span className="rounded-md border border-brand px-3 py-1.5 text-center text-label-sm text-brand-text">
                                    {t('billing.payment_methods.preview_nagad')}
                                </span>
                            ) : null}
                        </div>
                    </div>
                    <p className="text-caption text-secondary">
                        {t('billing.payment_methods.preview_note')}
                    </p>
                </Card>
            </div>

            <Card className="gap-0">
                <div className="flex flex-col gap-0.5 pb-3">
                    <h2 className="text-title text-primary">
                        {t('billing.payment_methods.verify_title')}
                    </h2>
                    <p className="text-caption text-secondary">
                        {t('billing.payment_methods.verify_note')}
                    </p>
                </div>
                <SettingRow
                    title={t('billing.payment_methods.auto_verify')}
                    note={t('billing.payment_methods.auto_verify_note')}
                >
                    <Switch
                        checked={rules.auto_verify}
                        onCheckedChange={(c) => setRule('auto_verify', c)}
                        aria-label={t('billing.payment_methods.auto_verify')}
                    />
                </SettingRow>
                <SettingRow
                    title={t('billing.payment_methods.manual_verify')}
                    note={t('billing.payment_methods.manual_verify_note')}
                >
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button
                                variant="secondary"
                                size="sm"
                                className="min-w-36 justify-between"
                            >
                                {t('billing.payment_methods.roles_count', {
                                    count: rules.manual_verify_roles.length,
                                })}
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            {(['owner', 'admin', 'agent'] as const).map((r) => (
                                <DropdownMenuCheckboxItem
                                    key={r}
                                    checked={rules.manual_verify_roles.includes(
                                        r,
                                    )}
                                    onCheckedChange={(c) =>
                                        setRule(
                                            'manual_verify_roles',
                                            c
                                                ? [
                                                      ...new Set([
                                                          ...rules.manual_verify_roles,
                                                          r,
                                                      ]),
                                                  ]
                                                : rules.manual_verify_roles.filter(
                                                      (x) => x !== r,
                                                  ),
                                        )
                                    }
                                >
                                    {t(`billing.payment_methods.roles.${r}`)}
                                </DropdownMenuCheckboxItem>
                            ))}
                        </DropdownMenuContent>
                    </DropdownMenu>
                </SettingRow>
                <SettingRow
                    title={t('billing.payment_methods.reminder')}
                    note={t('billing.payment_methods.reminder_note')}
                >
                    <Switch
                        checked={rules.reminder_2h}
                        onCheckedChange={(c) => setRule('reminder_2h', c)}
                        aria-label={t('billing.payment_methods.reminder')}
                    />
                </SettingRow>
            </Card>

            {connecting ? (
                <ConnectDialog
                    methodKey={connecting}
                    settings={settings}
                    onClose={() => setConnecting(null)}
                />
            ) : null}
        </div>
    );
}

const STATE_TONE: Record<string, BadgeTone> = {
    on: 'success',
    connected: 'success',
    not_connected: 'warning',
    manual: 'brand',
    soon: 'ai',
};

function MethodRow({
    methodKey,
    settings,
    onToggle,
    onConnect,
}: {
    methodKey: PaymentMethodKey;
    settings: PaymentSettings;
    onToggle: (on: boolean) => void;
    onConnect: () => void;
}) {
    const t = useT();
    const m = settings.methods[methodKey];
    const soon = methodKey === 'card';
    const manual = methodKey === 'rocket' || methodKey === 'bank';
    const state = soon
        ? 'soon'
        : manual
          ? 'manual'
          : methodKey === 'cod'
            ? 'on'
            : m.connected
              ? 'connected'
              : 'not_connected';
    const number = typeof m.number === 'string' ? m.number : '';
    const body = (() => {
        switch (methodKey) {
            case 'cod':
                return t('billing.payment_methods.items.cod.body', {
                    limit: formatBDT(Number(m.cod_limit_minor ?? 0)),
                });
            case 'bkash':
                return number
                    ? t('billing.payment_methods.items.bkash.body', {
                          number: localizeDigits(number),
                      })
                    : t('billing.payment_methods.items.bkash.body_empty');
            case 'nagad':
                return number
                    ? t('billing.payment_methods.items.nagad.body', {
                          number: localizeDigits(number),
                      })
                    : t('billing.payment_methods.items.nagad.body_empty');
            case 'bank':
                return m.account_number
                    ? t('billing.payment_methods.items.bank.body', {
                          bank:
                              typeof m.bank_name === 'string'
                                  ? m.bank_name
                                  : '',
                          last:
                              typeof m.account_number === 'string' ||
                              typeof m.account_number === 'number'
                                  ? String(m.account_number).slice(-4)
                                  : '',
                      })
                    : t('billing.payment_methods.items.bank.body_empty');
            default:
                return t(`billing.payment_methods.items.${methodKey}.body`);
        }
    })();
    const needsConnect = !soon && methodKey !== 'cod' && !m.connected;
    const logo = BRAND_LOGOS[methodKey === 'card' ? 'sslcommerz' : methodKey];

    return (
        <li className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-3">
                <span className="flex h-10 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md border border-default bg-white">
                    {logo ? (
                        <img
                            src={logo}
                            alt=""
                            className="max-h-7 max-w-10 object-contain"
                        />
                    ) : (
                        <span className="text-label-sm text-brand-text">
                            {methodKey === 'cod'
                                ? '৳'
                                : t(
                                      'billing.payment_methods.items.bank.title',
                                  ).slice(0, 3)}
                        </span>
                    )}
                </span>
                <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="flex flex-wrap items-center gap-2">
                        <span className="text-label-lg text-primary">
                            {t(
                                `billing.payment_methods.items.${methodKey}.title`,
                            )}
                        </span>
                        <Badge
                            tone={STATE_TONE[state]}
                            size="sm"
                            dot={state !== 'manual' && state !== 'soon'}
                        >
                            {t(`billing.payment_methods.state.${state}`)}
                        </Badge>
                    </span>
                    <span className="truncate text-caption text-secondary">
                        {body}
                    </span>
                </div>
            </div>
            <div className="flex shrink-0 items-center justify-end gap-3">
                <span className="text-caption text-secondary tabular">
                    {m.share_percent !== null && m.share_percent !== undefined
                        ? t('billing.payment_methods.share', {
                              percent: m.share_percent,
                          })
                        : '—'}
                </span>
                {needsConnect && !manual ? (
                    <Button
                        variant="secondary"
                        size="sm"
                        leadingIcon={<Plus />}
                        onClick={onConnect}
                    >
                        {t('billing.payment_methods.connect')}
                    </Button>
                ) : (
                    <>
                        {!soon && methodKey !== 'cod' ? (
                            <Button
                                variant="ghost"
                                size="xs"
                                onClick={onConnect}
                            >
                                {t('billing.payment_methods.details')}
                            </Button>
                        ) : null}
                        <Switch
                            checked={m.enabled}
                            disabled={soon || (manual && !m.connected)}
                            onCheckedChange={onToggle}
                            aria-label={t(
                                `billing.payment_methods.items.${methodKey}.title`,
                            )}
                        />
                    </>
                )}
            </div>
        </li>
    );
}

function SettingRow({
    title,
    note,
    children,
}: {
    title: string;
    note: string;
    children: React.ReactNode;
}) {
    return (
        <div className="flex items-center justify-between gap-4 border-t border-subtle py-4 first-of-type:border-t-0">
            <div className="flex min-w-0 flex-col gap-0.5">
                <span className="text-label-lg text-primary">{title}</span>
                <span className="text-caption text-secondary">{note}</span>
            </div>
            <div className="shrink-0">{children}</div>
        </div>
    );
}

function ConnectDialog({
    methodKey,
    settings,
    onClose,
}: {
    methodKey: PaymentMethodKey;
    settings: PaymentSettings;
    onClose: () => void;
}) {
    const t = useT();
    const m = settings.methods[methodKey];
    const str = (k: string) =>
        typeof m[k] === 'string' ? (m[k] as string) : '';
    const form = useForm({
        number: str('number'),
        bank_name: str('bank_name'),
        account_name: str('account_name'),
        account_number: str('account_number'),
        branch: str('branch'),
        app_key: '',
        app_secret: '',
        username: '',
        password: '',
        store_id: '',
        store_password: '',
    });
    const err = form.errors as Record<string, string | undefined>;

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        const d = form.data;
        const methods: Record<string, unknown> = {};
        const credentials: Record<string, unknown> = {};

        if (methodKey === 'bank') {
            methods.bank = {
                enabled: true,
                bank_name: d.bank_name,
                account_name: d.account_name,
                account_number: d.account_number,
                branch: d.branch,
            };
        } else {
            methods[methodKey] = { enabled: true, number: d.number || null };
        }

        if (methodKey === 'bkash' && d.app_key) {
            credentials.bkash = {
                app_key: d.app_key,
                app_secret: d.app_secret,
                username: d.username,
                password: d.password,
            };
        }

        if (methodKey === 'nagad' && d.store_id) {
            credentials.sslcommerz = {
                store_id: d.store_id,
                store_password: d.store_password,
            };
        }

        form.transform(() => ({
            methods,
            ...(Object.keys(credentials).length ? { credentials } : {}),
        }));
        form.patch(settingsUpdate.url(), {
            preserveScroll: true,
            onSuccess: onClose,
        });
    };

    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent>
                <form onSubmit={submit} className="contents">
                    <DialogHeader>
                        <DialogTitle>
                            {t('billing.payment_methods.connect_title', {
                                method: t(
                                    `billing.payment_methods.items.${methodKey}.title`,
                                ),
                            })}
                        </DialogTitle>
                        <DialogDescription>
                            {t('billing.payment_methods.connect_body')}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogBody className="flex flex-col gap-4">
                        {methodKey === 'bank' ? (
                            <>
                                <Field
                                    label={t(
                                        'billing.payment_methods.bank_name',
                                    )}
                                    error={err['methods.bank.bank_name']}
                                >
                                    <Input
                                        value={form.data.bank_name}
                                        onChange={(e) =>
                                            form.setData(
                                                'bank_name',
                                                e.target.value,
                                            )
                                        }
                                    />
                                </Field>
                                <Field
                                    label={t(
                                        'billing.payment_methods.account_name',
                                    )}
                                    error={err['methods.bank.account_name']}
                                >
                                    <Input
                                        value={form.data.account_name}
                                        onChange={(e) =>
                                            form.setData(
                                                'account_name',
                                                e.target.value,
                                            )
                                        }
                                    />
                                </Field>
                                <Field
                                    label={t(
                                        'billing.payment_methods.account_number',
                                    )}
                                    error={err['methods.bank.account_number']}
                                >
                                    <Input
                                        value={form.data.account_number}
                                        onChange={(e) =>
                                            form.setData(
                                                'account_number',
                                                e.target.value,
                                            )
                                        }
                                        inputMode="numeric"
                                    />
                                </Field>
                                <Field
                                    label={t('billing.payment_methods.branch')}
                                    error={err['methods.bank.branch']}
                                >
                                    <Input
                                        value={form.data.branch}
                                        onChange={(e) =>
                                            form.setData(
                                                'branch',
                                                e.target.value,
                                            )
                                        }
                                    />
                                </Field>
                            </>
                        ) : (
                            <Field
                                label={t(
                                    'billing.payment_methods.number_label',
                                )}
                                error={err[`methods.${methodKey}.number`]}
                            >
                                <Input
                                    value={form.data.number}
                                    onChange={(e) =>
                                        form.setData('number', e.target.value)
                                    }
                                    inputMode="tel"
                                    placeholder="01XXXXXXXXX"
                                />
                            </Field>
                        )}
                        {methodKey === 'bkash' ? (
                            <fieldset className="flex flex-col gap-3 rounded-md border border-default p-3">
                                <legend className="px-1 text-label text-secondary">
                                    {t('billing.payment_methods.gateway_keys')}
                                </legend>
                                <Field
                                    label={t('billing.payment_methods.app_key')}
                                    error={err['credentials.bkash.app_key']}
                                >
                                    <Input
                                        value={form.data.app_key}
                                        onChange={(e) =>
                                            form.setData(
                                                'app_key',
                                                e.target.value,
                                            )
                                        }
                                        autoComplete="off"
                                    />
                                </Field>
                                <Field
                                    label={t(
                                        'billing.payment_methods.app_secret',
                                    )}
                                    error={err['credentials.bkash.app_secret']}
                                >
                                    <PasswordInput
                                        value={form.data.app_secret}
                                        onChange={(e) =>
                                            form.setData(
                                                'app_secret',
                                                e.target.value,
                                            )
                                        }
                                        autoComplete="off"
                                    />
                                </Field>
                                <div className="grid gap-3 sm:grid-cols-2">
                                    <Field
                                        label={t(
                                            'billing.payment_methods.username',
                                        )}
                                        error={
                                            err['credentials.bkash.username']
                                        }
                                    >
                                        <Input
                                            value={form.data.username}
                                            onChange={(e) =>
                                                form.setData(
                                                    'username',
                                                    e.target.value,
                                                )
                                            }
                                            autoComplete="off"
                                        />
                                    </Field>
                                    <Field
                                        label={t(
                                            'billing.payment_methods.password',
                                        )}
                                        error={
                                            err['credentials.bkash.password']
                                        }
                                    >
                                        <PasswordInput
                                            value={form.data.password}
                                            onChange={(e) =>
                                                form.setData(
                                                    'password',
                                                    e.target.value,
                                                )
                                            }
                                            autoComplete="new-password"
                                        />
                                    </Field>
                                </div>
                            </fieldset>
                        ) : null}
                        {methodKey === 'nagad' ? (
                            <fieldset className="flex flex-col gap-3 rounded-md border border-default p-3">
                                <legend className="px-1 text-label text-secondary">
                                    {t('billing.payment_methods.gateway_keys')}
                                </legend>
                                <Field
                                    label={t(
                                        'billing.payment_methods.store_id',
                                    )}
                                    error={
                                        err['credentials.sslcommerz.store_id']
                                    }
                                >
                                    <Input
                                        value={form.data.store_id}
                                        onChange={(e) =>
                                            form.setData(
                                                'store_id',
                                                e.target.value,
                                            )
                                        }
                                        autoComplete="off"
                                    />
                                </Field>
                                <Field
                                    label={t(
                                        'billing.payment_methods.store_password',
                                    )}
                                    error={
                                        err[
                                            'credentials.sslcommerz.store_password'
                                        ]
                                    }
                                >
                                    <PasswordInput
                                        value={form.data.store_password}
                                        onChange={(e) =>
                                            form.setData(
                                                'store_password',
                                                e.target.value,
                                            )
                                        }
                                        autoComplete="new-password"
                                    />
                                </Field>
                            </fieldset>
                        ) : null}
                    </DialogBody>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={onClose}
                        >
                            {t('billing.actions.cancel')}
                        </Button>
                        <Button type="submit" loading={form.processing}>
                            {t('billing.actions.save')}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

PaymentMethods.layout = (page: React.ReactNode) => (
    <AppLayout
        breadcrumbs={[
            {
                label: translateKey('core.nav.settings'),
                href: settingsHome.url(),
            },
            { label: translateKey('billing.payment_methods.title') },
        ]}
    >
        <SettingsLayout settingsWide settingsHideHeader>
            {page}
        </SettingsLayout>
    </AppLayout>
);
