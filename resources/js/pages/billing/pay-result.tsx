import { Head } from '@inertiajs/react';
import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import type * as React from 'react';
import { Logo } from '@/components/shell/logo';
import { Card } from '@/components/ui/card';
import { useT } from '@/i18n';
import { formatBDT, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';

type Props = {
    status:
        | 'paid'
        | 'failed'
        | 'cancelled'
        | 'pending'
        | 'pending_verification';
    amount_minor: number;
    shop: string;
    order_number: number | string | null;
    trx_id: string | null;
};

/** Public result page for a customer's order advance payment (after bKash / SSLCommerz). No app shell. */
export default function PayResult({
    status,
    amount_minor,
    shop,
    order_number,
    trx_id,
}: Props) {
    const t = useT();
    const paid = status === 'paid';
    const failed = status === 'failed' || status === 'cancelled';

    return (
        <main className="flex min-h-screen items-center justify-center bg-canvas p-4">
            <Head title={t('billing.pay.title')} />
            <Card
                className="w-full max-w-sm items-center gap-4 p-8 text-center shadow-md"
                aria-live="polite"
            >
                <Logo />
                <span
                    className={cn(
                        'flex size-14 items-center justify-center rounded-full [&_svg]:size-7',
                        paid
                            ? 'bg-success-subtle text-success-text'
                            : failed
                              ? 'bg-danger-subtle text-danger-text'
                              : 'bg-warning-subtle text-warning-text',
                    )}
                >
                    {paid ? <CheckCircle2 /> : failed ? <XCircle /> : <Clock />}
                </span>
                <h1 className="text-h4 text-primary">
                    {t(
                        paid
                            ? 'billing.pay.paid_title'
                            : failed
                              ? 'billing.pay.failed_title'
                              : 'billing.pay.pending_title',
                    )}
                </h1>
                <p className="text-body-sm text-secondary">
                    {paid
                        ? t('billing.pay.paid_body', {
                              shop,
                              amount: formatBDT(amount_minor),
                              order:
                                  order_number !== null
                                      ? formatNumber(Number(order_number))
                                      : '',
                          })
                        : failed
                          ? t('billing.pay.failed_body')
                          : t('billing.pay.pending_body')}
                </p>
                {trx_id ? (
                    <p className="font-mono text-caption text-secondary">
                        {t('billing.pay.trx', { trx: trx_id })}
                    </p>
                ) : null}
            </Card>
        </main>
    );
}

PayResult.layout = (page: React.ReactNode) => page;
