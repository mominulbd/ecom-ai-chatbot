import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    Check,
    Info,
    PlayCircle,
    ShieldCheck,
    Sparkles,
    Zap,
} from 'lucide-react';
import * as React from 'react';
import type {
    BillingSummary,
    CheckoutMethod,
    Pack,
    Payment,
    Plan,
    Quote,
} from '@/components/billing/types';
import {
    BillingTabs,
    billingLayout,
    MethodLogo,
    PaymentStatusBadge,
} from '@/components/billing/ui';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { useT } from '@/i18n';
import { formatBDT, formatDate, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { ledger } from '@/routes/billing';
import { store as checkoutStore } from '@/routes/billing/checkout';

type Props = {
    summary: BillingSummary;
    packs: Pack[];
    selection: {
        purpose: 'plan' | 'topup';
        plan_key: string | null;
        billing_cycle: 'monthly' | 'annual' | null;
        credits: number | null;
        coupon: string | null;
    };
    plan: Plan | null;
    quote: Quote;
    recent_topups: { data: Payment[] } | Payment[];
    manual: { bkash_number: string } | null;
};

/** Top-up / plan checkout — Figma 33:101831: ① pack (or pass) ② payment method · order summary with VAT split, promo, BIN. */
export default function BillingCheckout({
    summary,
    packs,
    selection,
    plan,
    quote,
    recent_topups,
    manual,
}: Props) {
    const t = useT();
    const { workspace } = usePage().props;
    const isPlan = selection.purpose === 'plan';
    const recent = Array.isArray(recent_topups)
        ? recent_topups
        : recent_topups.data;
    const methods: CheckoutMethod[] = [
        'bkash',
        'nagad',
        'card',
        ...(manual ? (['manual'] as const) : []),
    ];
    const form = useForm({
        purpose: selection.purpose,
        plan_key: selection.plan_key,
        billing_cycle: selection.billing_cycle ?? 'monthly',
        credits: selection.credits,
        method: 'bkash' as CheckoutMethod,
        coupon: selection.coupon ?? '',
        bin: summary.subscription.billing_details.bin ?? '',
        trx_id: '',
        payer_number: '',
    });

    const requote = (
        query: Record<string, string | number | null | undefined>,
    ) => {
        const url = new URL(window.location.href);
        Object.entries(query).forEach(([k, v]) =>
            v === null || v === undefined || v === ''
                ? url.searchParams.delete(k)
                : url.searchParams.set(k, String(v)),
        );
        router.get(
            url.pathname + url.search,
            {},
            {
                preserveScroll: true,
                preserveState: true,
                only: ['quote', 'selection', 'plan'],
                replace: true,
            },
        );
    };

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        form.post(checkoutStore.url());
    };

    const methodLabel = t(`billing.checkout.method_title.${form.data.method}`);
    const after = isPlan
        ? t('billing.checkout.after_plan', {
              plan: plan?.name ?? '',
              replies: formatNumber(plan?.ai_replies ?? 0),
          })
        : t('billing.checkout.after_balance', {
              credits: formatNumber(summary.credits + (selection.credits ?? 0)),
          });

    return (
        <div className="flex flex-col gap-6">
            <Head
                title={
                    isPlan
                        ? t('billing.checkout.plan_title', {
                              plan: plan?.name ?? '',
                          })
                        : t('billing.checkout.topup_title')
                }
            />
            <PageHeader
                title={
                    isPlan
                        ? t('billing.checkout.plan_title', {
                              plan: plan?.name ?? '',
                          })
                        : t('billing.checkout.topup_title')
                }
                description={
                    isPlan
                        ? t('billing.checkout.plan_description')
                        : t('billing.checkout.topup_description')
                }
                actions={
                    <Link
                        href="/tutorials"
                        className="inline-flex items-center gap-1.5 text-label text-link hover:underline"
                    >
                        <PlayCircle className="size-4" aria-hidden />
                        {t('billing.checkout.how_video')}
                    </Link>
                }
            >
                <BillingTabs />
            </PageHeader>

            <form
                onSubmit={submit}
                className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]"
            >
                <div className="flex flex-col gap-6">
                    <Card className="gap-5 p-6 shadow-sm">
                        <StepTitle
                            n={1}
                            title={
                                isPlan
                                    ? t('billing.checkout.step_plan')
                                    : t('billing.checkout.step_pack')
                            }
                        >
                            {t('billing.checkout.balance', {
                                credits: formatNumber(summary.credits),
                                left: formatNumber(summary.plan_replies_left),
                            })}
                        </StepTitle>

                        {isPlan && plan ? (
                            <SegmentedControl
                                label={t('billing.checkout.step_plan')}
                                value={form.data.billing_cycle}
                                onValueChange={(v) => {
                                    form.setData('billing_cycle', v);
                                    requote({ cycle: v });
                                }}
                                options={[
                                    {
                                        value: 'monthly',
                                        label: `${t('billing.plans.monthly')} · ${formatBDT(plan.price_minor)}`,
                                    },
                                    ...(plan.annual_price_minor
                                        ? [
                                              {
                                                  value: 'annual' as const,
                                                  label: `${t('billing.plans.annual')} · ${formatBDT(plan.annual_price_minor)}`,
                                              },
                                          ]
                                        : []),
                                ]}
                            />
                        ) : (
                            <div
                                className="grid gap-3 md:grid-cols-3"
                                role="radiogroup"
                                aria-label={t('billing.checkout.step_pack')}
                            >
                                {packs.map((p) => {
                                    const active =
                                        form.data.credits === p.credits;

                                    return (
                                        <button
                                            key={p.credits}
                                            type="button"
                                            role="radio"
                                            aria-checked={active}
                                            onClick={() => {
                                                form.setData(
                                                    'credits',
                                                    p.credits,
                                                );
                                                requote({ credits: p.credits });
                                            }}
                                            className={cn(
                                                'flex flex-col gap-3 rounded-lg border p-5 text-start transition-colors',
                                                active
                                                    ? 'border-brand bg-brand-subtle shadow-sm'
                                                    : 'border-default hover:bg-hover',
                                            )}
                                        >
                                            <span className="flex items-center justify-between gap-2">
                                                <span
                                                    className={cn(
                                                        'flex size-4 items-center justify-center rounded-xs border',
                                                        active
                                                            ? 'border-brand bg-brand text-on-brand'
                                                            : 'border-strong',
                                                    )}
                                                    aria-hidden
                                                >
                                                    {active ? (
                                                        <Check className="size-3" />
                                                    ) : null}
                                                </span>
                                                {p.badge === 'popular' ? (
                                                    <span className="text-label-sm text-brand-text">
                                                        {t(
                                                            'billing.checkout.most_popular',
                                                        )}
                                                    </span>
                                                ) : p.badge ? (
                                                    <Badge size="sm">
                                                        {t(
                                                            'billing.checkout.season',
                                                        )}
                                                    </Badge>
                                                ) : null}
                                            </span>
                                            <span className="flex items-baseline gap-1.5">
                                                <span className="text-h3 text-primary tabular">
                                                    {formatNumber(p.credits)}
                                                </span>
                                                <span className="text-caption text-secondary">
                                                    {t(
                                                        'billing.overview.credits_unit',
                                                    )}
                                                </span>
                                            </span>
                                            <span className="text-h2 text-primary tabular">
                                                {formatBDT(p.price_minor)}
                                            </span>
                                            <span className="flex flex-wrap items-center gap-2 text-caption text-secondary">
                                                {t(
                                                    'billing.overview.per_reply',
                                                    {
                                                        price: formatBDT(
                                                            p.per_reply_minor,
                                                        ),
                                                    },
                                                )}
                                                {p.saving_percent > 0 ? (
                                                    <Badge
                                                        tone="success"
                                                        size="sm"
                                                    >
                                                        {t(
                                                            'billing.checkout.saving',
                                                            {
                                                                percent:
                                                                    p.saving_percent,
                                                            },
                                                        )}
                                                    </Badge>
                                                ) : null}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        )}

                        <div className="flex flex-col gap-2 rounded-md bg-subtle px-4 py-3 text-caption text-secondary">
                            <div className="flex flex-wrap gap-x-5 gap-y-1">
                                {(
                                    [
                                        'no_expiry',
                                        'plan_first',
                                        'instant',
                                    ] as const
                                ).map((k) => (
                                    <span
                                        key={k}
                                        className="flex items-center gap-1.5"
                                    >
                                        <Check
                                            className="size-4 text-success"
                                            aria-hidden
                                        />
                                        {t(`billing.checkout.perks.${k}`)}
                                    </span>
                                ))}
                            </div>
                            <span className="flex items-center gap-1.5">
                                <Info className="size-4" aria-hidden />
                                {t('billing.checkout.pro_note')}
                            </span>
                        </div>
                    </Card>

                    <Card className="gap-5 p-6 shadow-sm">
                        <StepTitle
                            n={2}
                            title={t('billing.checkout.step_method')}
                        >
                            {t('billing.checkout.method_note')}
                        </StepTitle>
                        <div
                            className="flex flex-col gap-3"
                            role="radiogroup"
                            aria-label={t('billing.checkout.step_method')}
                        >
                            {methods.map((m) => {
                                const active = form.data.method === m;

                                return (
                                    <label
                                        key={m}
                                        className={cn(
                                            'flex cursor-pointer items-center gap-4 rounded-lg border px-4 py-3 transition-colors',
                                            active
                                                ? 'border-brand bg-brand-subtle'
                                                : 'border-default hover:bg-hover',
                                        )}
                                    >
                                        <input
                                            type="radio"
                                            name="method"
                                            value={m}
                                            checked={active}
                                            onChange={() =>
                                                form.setData('method', m)
                                            }
                                            className="size-4 accent-[var(--color-brand,#4f46e5)]"
                                        />
                                        <MethodLogo
                                            method={
                                                m === 'manual' ? 'bkash' : m
                                            }
                                        />
                                        <span className="flex min-w-0 flex-col">
                                            <span className="text-label-lg text-primary">
                                                {t(
                                                    `billing.checkout.method_title.${m}`,
                                                )}
                                            </span>
                                            <span className="text-caption text-secondary">
                                                {t(
                                                    `billing.checkout.method_desc.${m}`,
                                                )}
                                            </span>
                                        </span>
                                    </label>
                                );
                            })}
                        </div>
                        {form.data.method === 'manual' && manual ? (
                            <div className="flex flex-col gap-3 rounded-md border border-default p-4">
                                <p className="text-body-sm text-secondary">
                                    {t('billing.checkout.manual_send_to', {
                                        amount: formatBDT(quote.total_minor),
                                        number: manual.bkash_number,
                                    })}
                                </p>
                                <div className="grid gap-3 sm:grid-cols-2">
                                    <Field
                                        label={t('billing.checkout.trx_id')}
                                        error={form.errors.trx_id}
                                        required
                                    >
                                        <Input
                                            value={form.data.trx_id}
                                            onChange={(e) =>
                                                form.setData(
                                                    'trx_id',
                                                    e.target.value.toUpperCase(),
                                                )
                                            }
                                            autoComplete="off"
                                        />
                                    </Field>
                                    <Field
                                        label={t(
                                            'billing.checkout.payer_number',
                                        )}
                                        error={form.errors.payer_number}
                                    >
                                        <Input
                                            value={form.data.payer_number}
                                            onChange={(e) =>
                                                form.setData(
                                                    'payer_number',
                                                    e.target.value,
                                                )
                                            }
                                            inputMode="tel"
                                        />
                                    </Field>
                                </div>
                            </div>
                        ) : null}
                        {form.errors.method ? (
                            <p className="text-caption text-danger-text">
                                {form.errors.method}
                            </p>
                        ) : null}
                    </Card>
                </div>

                <Card className="gap-4 p-6 shadow-md xl:sticky xl:top-20">
                    <h2 className="text-title text-primary">
                        {t('billing.checkout.summary')}
                    </h2>
                    <div className="flex items-center gap-3 rounded-md bg-subtle p-4">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-surface text-brand-text">
                            <Zap className="size-4" aria-hidden />
                        </span>
                        <div className="flex min-w-0 flex-1 flex-col">
                            <span className="text-label text-primary">
                                {isPlan
                                    ? t('billing.checkout.plan_line', {
                                          plan: plan?.name ?? '',
                                          cycle: t(
                                              `billing.cycle.${form.data.billing_cycle}`,
                                          ),
                                      })
                                    : t('billing.checkout.topup_line', {
                                          count: formatNumber(
                                              selection.credits ?? 0,
                                          ),
                                      })}
                            </span>
                            <span className="truncate text-caption text-secondary">
                                {isPlan
                                    ? t('billing.checkout.pass_ws', {
                                          days:
                                              form.data.billing_cycle ===
                                              'annual'
                                                  ? 360
                                                  : 30,
                                          workspace: workspace?.name ?? '',
                                      })
                                    : t('billing.checkout.no_expiry_ws', {
                                          workspace: workspace?.name ?? '',
                                      })}
                            </span>
                        </div>
                        <span className="text-label text-primary tabular">
                            {formatBDT(quote.list_minor)}
                        </span>
                    </div>
                    <dl className="flex flex-col gap-3 text-body-sm">
                        <Row
                            label={t('billing.checkout.ex_vat')}
                            value={formatBDT(quote.subtotal_minor)}
                        />
                        <Row
                            label={t('billing.checkout.vat')}
                            value={formatBDT(quote.vat_minor)}
                        />
                        {quote.discount_minor > 0 ? (
                            <Row
                                label={t('billing.checkout.discount')}
                                value={`−${formatBDT(quote.discount_minor)}`}
                                tone="success"
                            />
                        ) : null}
                        <div className="flex items-center justify-between gap-2 border-t border-subtle pt-3">
                            <dt className="text-body text-primary">
                                {t('billing.checkout.total')}
                            </dt>
                            <dd className="text-h4 text-primary tabular">
                                {formatBDT(quote.total_minor)}
                            </dd>
                        </div>
                    </dl>
                    <Field
                        label={t('billing.checkout.promo')}
                        hint={
                            quote.coupon_status === 'applied'
                                ? t('billing.checkout.promo_applied')
                                : quote.coupon_status === 'invalid'
                                  ? undefined
                                  : t('billing.checkout.promo_not_applied')
                        }
                        error={
                            quote.coupon_status === 'invalid'
                                ? t('billing.checkout.promo_invalid')
                                : form.errors.coupon
                        }
                    >
                        <Input
                            value={form.data.coupon}
                            onChange={(e) =>
                                form.setData(
                                    'coupon',
                                    e.target.value.toUpperCase(),
                                )
                            }
                            onBlur={() =>
                                form.data.coupon !== (selection.coupon ?? '') &&
                                requote({ coupon: form.data.coupon })
                            }
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    e.preventDefault();
                                    requote({ coupon: form.data.coupon });
                                }
                            }}
                            autoComplete="off"
                        />
                    </Field>
                    <Field
                        label={t('billing.checkout.bin')}
                        hint={t('billing.checkout.bin_hint')}
                        error={form.errors.bin}
                    >
                        <Input
                            value={form.data.bin}
                            onChange={(e) =>
                                form.setData('bin', e.target.value)
                            }
                            inputMode="numeric"
                            className="tabular"
                        />
                    </Field>
                    <p className="flex items-center gap-2 rounded-md border border-subtle px-3 py-2.5 text-caption text-secondary">
                        <Sparkles className="size-4 text-accent" aria-hidden />
                        {after}
                    </p>
                    <Button
                        type="submit"
                        size="lg"
                        block
                        loading={form.processing}
                        leadingIcon={<ShieldCheck />}
                    >
                        {form.data.method === 'manual'
                            ? t('billing.checkout.submit_manual')
                            : t('billing.checkout.pay_with', {
                                  amount: formatBDT(quote.total_minor),
                                  method: methodLabel,
                              })}
                    </Button>
                    <p className="flex items-center justify-center gap-1.5 text-caption text-secondary">
                        <ShieldCheck className="size-4" aria-hidden />
                        {t('billing.checkout.secure_note')}
                    </p>
                </Card>
            </form>

            {!isPlan ? (
                <Card className="gap-3 p-5 shadow-sm">
                    <div className="flex items-center justify-between gap-2">
                        <h2 className="text-title text-primary">
                            {t('billing.checkout.previous')}
                        </h2>
                        <Link
                            href={ledger.url()}
                            className="text-label text-link hover:underline"
                        >
                            {t('billing.actions.view_ledger')}
                        </Link>
                    </div>
                    {recent.length === 0 ? (
                        <p className="text-body-sm text-secondary">
                            {t('billing.ledger.empty_body')}
                        </p>
                    ) : (
                        <ul className="flex flex-col divide-y divide-subtle">
                            {recent.map((p) => (
                                <li
                                    key={p.id}
                                    className="flex items-center gap-4 py-3 text-body-sm"
                                >
                                    <span className="w-28 shrink-0 text-caption text-secondary">
                                        {p.paid_at
                                            ? formatDate(p.paid_at)
                                            : '—'}
                                    </span>
                                    <span className="flex-1 text-label text-primary">
                                        {t('billing.checkout.replies', {
                                            count: formatNumber(p.credits ?? 0),
                                        })}
                                    </span>
                                    <span className="hidden text-secondary sm:inline">
                                        {p.payer_label ??
                                            t(
                                                `billing.methods.${p.method ?? 'manual'}`,
                                            )}
                                    </span>
                                    <span className="text-label text-primary tabular">
                                        {formatBDT(p.amount_minor)}
                                    </span>
                                    <PaymentStatusBadge status={p.status} />
                                </li>
                            ))}
                        </ul>
                    )}
                </Card>
            ) : null}
        </div>
    );
}

function StepTitle({
    n,
    title,
    children,
}: {
    n: number;
    title: string;
    children: React.ReactNode;
}) {
    return (
        <div className="flex items-start gap-3">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand text-label-sm text-on-brand tabular">
                {formatNumber(n)}
            </span>
            <div className="flex flex-col gap-0.5">
                <h2 className="text-title text-primary">{title}</h2>
                <p className="text-caption text-secondary">{children}</p>
            </div>
        </div>
    );
}

function Row({
    label,
    value,
    tone,
}: {
    label: string;
    value: string;
    tone?: 'success';
}) {
    return (
        <div className="flex items-center justify-between gap-2">
            <dt className="text-secondary">{label}</dt>
            <dd
                className={cn(
                    'tabular',
                    tone === 'success' ? 'text-success-text' : 'text-primary',
                )}
            >
                {value}
            </dd>
        </div>
    );
}

BillingCheckout.layout = billingLayout('billing.tabs.topup');
