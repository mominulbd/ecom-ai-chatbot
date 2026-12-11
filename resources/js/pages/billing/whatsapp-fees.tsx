import { Head } from '@inertiajs/react';
import { Check, MessageCircle } from 'lucide-react';
import { BillingTabs, billingLayout } from '@/components/billing/ui';
import { Card } from '@/components/ui/card';
import {
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { useT } from '@/i18n';

/** WhatsApp fees explainer (Meta bills the merchant directly in USD; no Figma frame — built from the billing card kit). */
export default function BillingWhatsappFees() {
    const t = useT();
    const rates: [string, string, string][] = [
        ['service', t('billing.whatsapp.free'), '—'],
        ['utility', '$0.0073', '≈ ৳0.88'],
        ['marketing', '$0.0107', '≈ ৳1.29'],
    ];

    return (
        <div className="flex flex-col gap-6">
            <Head title={t('billing.whatsapp.title')} />
            <header className="flex flex-col gap-4">
                <div className="flex flex-col gap-1">
                    <h1 className="text-h2 text-primary sm:text-h1">
                        {t('billing.whatsapp.title')}
                    </h1>
                    <p className="text-body text-secondary">
                        {t('billing.whatsapp.description')}
                    </p>
                </div>
                <BillingTabs />
            </header>

            <Card className="gap-4 p-6 shadow-sm">
                <h2 className="flex items-center gap-2 text-title text-primary">
                    <MessageCircle
                        className="size-5 text-success"
                        aria-hidden
                    />
                    {t('billing.tabs.whatsapp')}
                </h2>
                <ul className="flex flex-col gap-3">
                    {(['free', 'card', 'ctwa', 'templates'] as const).map(
                        (k) => (
                            <li
                                key={k}
                                className="flex items-start gap-2 text-body-sm text-primary"
                            >
                                <Check
                                    className="mt-0.5 size-4 shrink-0 text-success"
                                    aria-hidden
                                />
                                {t(`billing.whatsapp.points.${k}`)}
                            </li>
                        ),
                    )}
                </ul>
            </Card>

            <section className="flex flex-col gap-3">
                <h2 className="text-h4 text-primary">
                    {t('billing.whatsapp.rates')}
                </h2>
                <TableContainer>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>
                                    {t('billing.plans.feature')}
                                </TableHead>
                                <TableHead align="end">USD</TableHead>
                                <TableHead align="end">BDT</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {rates.map(([k, usd, bdt]) => (
                                <TableRow key={k}>
                                    <TableCell>
                                        {t(`billing.whatsapp.${k}`)}
                                    </TableCell>
                                    <TableCell align="end" className="tabular">
                                        {usd}
                                    </TableCell>
                                    <TableCell
                                        align="end"
                                        className="text-secondary tabular"
                                    >
                                        {bdt}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </TableContainer>
            </section>
        </div>
    );
}

BillingWhatsappFees.layout = billingLayout('billing.tabs.whatsapp');
