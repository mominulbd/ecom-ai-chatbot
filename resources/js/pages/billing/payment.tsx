import { Head, Link, router } from '@inertiajs/react';
import { CheckCircle2, Clock, ExternalLink, XCircle } from 'lucide-react';
import * as React from 'react';
import type { BillingSummary, Payment, Plan } from '@/components/billing/types';
import { billingLayout, MethodLogo } from '@/components/billing/ui';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import { useT } from '@/i18n';
import {
    formatBDT,
    formatDateTime,
    formatNumber,
    formatDate,
} from '@/lib/format';
import { cn } from '@/lib/utils';
import { checkout, index as billingIndex } from '@/routes/billing';
import { show as invoiceShow } from '@/routes/billing/invoices';

type Props = {
    payment: Payment;
    plan: Plan | null;
    summary: BillingSummary;
};

/** Payment result — redirecting / success / failed / cancelled / pending verification. Polls while pending. */
export default function BillingPayment({ payment, plan, summary }: Props) {
    const t = useT();
    const state = payment.status;
    const method = t(`billing.methods.${payment.method ?? 'manual'}`);

    React.useEffect(() => {
        if (state !== 'pending' && state !== 'pending_verification') {
            return;
        }

        const id = window.setInterval(
            () => router.reload({ only: ['payment', 'summary'] }),
            state === 'pending' ? 4000 : 30000,
        );

        return () => window.clearInterval(id);
    }, [state]);

    const view =
        state === 'paid'
            ? {
                  icon: <CheckCircle2 className="size-8" />,
                  tone: 'bg-success-subtle text-success-text',
                  title: t('billing.result.success_title'),
                  body:
                      payment.purpose === 'topup'
                          ? t('billing.result.success_topup', {
                                count: formatNumber(payment.credits ?? 0),
                            })
                          : t('billing.result.success_plan', {
                                plan: plan?.name ?? payment.plan_key ?? '',
                                date: summary.subscription.ends_at
                                    ? formatDate(summary.subscription.ends_at)
                                    : '',
                            }),
              }
            : state === 'failed'
              ? {
                    icon: <XCircle className="size-8" />,
                    tone: 'bg-danger-subtle text-danger-text',
                    title: t('billing.result.failed_title'),
                    body: t('billing.result.failed_body'),
                }
              : state === 'cancelled'
                ? {
                      icon: <XCircle className="size-8" />,
                      tone: 'bg-subtle text-secondary',
                      title: t('billing.result.cancelled_title'),
                      body: t('billing.result.cancelled_body'),
                  }
                : state === 'pending_verification'
                  ? {
                        icon: <Clock className="size-8" />,
                        tone: 'bg-warning-subtle text-warning-text',
                        title: t('billing.result.pending_title'),
                        body: t('billing.result.verification_body', {
                            trx: payment.gateway_trx_id ?? '',
                        }),
                    }
                  : payment.redirect_url
                    ? {
                          icon: <Spinner className="size-8" />,
                          tone: 'bg-brand-subtle text-brand-text',
                          title: t('billing.result.redirecting_title'),
                          body: t('billing.result.redirecting_body', {
                              method,
                          }),
                      }
                    : {
                          icon: <Spinner className="size-8" />,
                          tone: 'bg-brand-subtle text-brand-text',
                          title: t('billing.result.pending_title'),
                          body: t('billing.result.pending_body', { method }),
                      };

    const retryQuery =
        payment.purpose === 'plan'
            ? {
                  plan: payment.plan_key ?? 'growth',
                  cycle: payment.billing_cycle ?? 'monthly',
              }
            : { credits: payment.credits ?? 2500 };

    return (
        <div className="mx-auto flex w-full max-w-lg flex-col gap-6 py-6">
            <Head title={view.title} />
            <Card
                className="items-center gap-5 p-8 text-center shadow-md"
                aria-live="polite"
            >
                <span
                    className={cn(
                        'flex size-16 items-center justify-center rounded-full',
                        view.tone,
                    )}
                >
                    {view.icon}
                </span>
                <div className="flex flex-col gap-2">
                    <h1 className="text-h3 text-primary">{view.title}</h1>
                    <p className="text-body text-secondary">{view.body}</p>
                </div>
                <dl className="flex w-full flex-col gap-2 rounded-md bg-subtle p-4 text-body-sm">
                    <div className="flex items-center justify-between gap-2">
                        <dt className="text-secondary">
                            {t('billing.result.amount')}
                        </dt>
                        <dd className="text-label text-primary tabular">
                            {formatBDT(payment.amount_minor)}
                        </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                        <dt className="text-secondary">
                            {t('billing.result.method')}
                        </dt>
                        <dd className="flex items-center gap-2 text-primary">
                            <MethodLogo
                                method={payment.method}
                                className="size-6 [&_img]:size-4"
                            />
                            {payment.payer_label ?? method}
                        </dd>
                    </div>
                    {payment.gateway_trx_id ? (
                        <div className="flex items-center justify-between gap-2">
                            <dt className="text-secondary">
                                {t('billing.result.trx')}
                            </dt>
                            <dd className="font-mono text-primary">
                                {payment.gateway_trx_id}
                            </dd>
                        </div>
                    ) : null}
                    <div className="flex items-center justify-between gap-2">
                        <dt className="text-secondary">
                            {t('billing.result.reference')}
                        </dt>
                        <dd className="font-mono text-primary">
                            {payment.tran_id}
                        </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                        <dt className="text-secondary">
                            {t('billing.result.time')}
                        </dt>
                        <dd className="text-primary">
                            {formatDateTime(
                                payment.paid_at ?? payment.created_at,
                            )}
                        </dd>
                    </div>
                </dl>
                <div className="flex w-full flex-col gap-2 sm:flex-row sm:justify-center">
                    {state === 'pending' && payment.redirect_url ? (
                        <Button asChild trailingIcon={<ExternalLink />}>
                            <a href={payment.redirect_url}>
                                {t('billing.result.open_gateway')}
                            </a>
                        </Button>
                    ) : null}
                    {state === 'failed' || state === 'cancelled' ? (
                        <Button asChild>
                            <Link href={checkout.url({ query: retryQuery })}>
                                {t('billing.actions.retry')}
                            </Link>
                        </Button>
                    ) : null}
                    {state === 'paid' && payment.invoice_id ? (
                        <Button asChild variant="secondary">
                            <Link href={invoiceShow.url(payment.invoice_id)}>
                                {t('billing.actions.view_invoice')}
                            </Link>
                        </Button>
                    ) : null}
                    <Button
                        asChild
                        variant={state === 'paid' ? 'primary' : 'secondary'}
                    >
                        <Link href={billingIndex.url()}>
                            {t('billing.actions.back_to_billing')}
                        </Link>
                    </Button>
                </div>
            </Card>
        </div>
    );
}

BillingPayment.layout = billingLayout('billing.tabs.topup');
