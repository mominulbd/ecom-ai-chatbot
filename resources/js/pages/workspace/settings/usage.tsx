import { Head, Link, router } from '@inertiajs/react';
import { BarChart3 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { SegmentedControl } from '@/components/ui/segmented-control';
import type { UsageSummary } from '@/components/workspace/settings/types';
import { t as translate, useT } from '@/i18n';
import { formatCompact, formatDate, formatNumber } from '@/lib/format';
import {
    index as settingsHome,
    usage as usageRoute,
} from '@/routes/workspace/settings';

type Props = {
    usage: UsageSummary;
    period: UsageSummary['period'];
    billing_url: string | null;
};

const usd = (micros: number) =>
    `$${(micros / 1_000_000).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: micros < 10_000 && micros > 0 ? 4 : 2 })}`;

/** AI usage — replies, tokens and cost per provider (no dedicated Figma frame; built from the Settings card/table kit). */
export default function UsageSettings({ usage, period, billing_url }: Props) {
    const t = useT();
    const maxDaily = Math.max(1, ...usage.daily.map((d) => d.ai_replies));
    const totalCost = Math.max(1, usage.cost_usd_micros);
    const empty = usage.calls === 0 && usage.ai_replies === 0;

    const kpis = [
        {
            label: t('workspace.settings.usage.kpis.replies'),
            value: formatNumber(usage.ai_replies),
        },
        {
            label: t('workspace.settings.usage.kpis.tokens'),
            value: `${formatCompact(usage.input_tokens)} / ${formatCompact(usage.output_tokens)}`,
        },
        {
            label: t('workspace.settings.usage.kpis.cost'),
            value: usd(usage.cost_usd_micros),
        },
        {
            label: t('workspace.settings.usage.kpis.calls'),
            value: formatNumber(usage.calls),
            hint: usage.failed_calls
                ? t('workspace.settings.usage.kpis.failed', {
                      count: usage.failed_calls,
                  })
                : null,
        },
    ];

    return (
        <div className="flex flex-col gap-6">
            <Head title={t('workspace.settings.usage.title')} />
            <PageHeader
                title={t('workspace.settings.usage.title')}
                description={t('workspace.settings.usage.description')}
                actions={
                    <>
                        <SegmentedControl
                            size="sm"
                            label={t('workspace.settings.usage.period_label')}
                            value={period}
                            onValueChange={(p) =>
                                router.get(
                                    usageRoute.url({ query: { period: p } }),
                                    {},
                                    {
                                        preserveScroll: true,
                                        preserveState: true,
                                    },
                                )
                            }
                            options={(['7d', '30d', '90d'] as const).map(
                                (p) => ({
                                    value: p,
                                    label: t(
                                        `workspace.settings.usage.periods.${p}`,
                                    ),
                                }),
                            )}
                        />
                        {billing_url ? (
                            <Button asChild variant="secondary" size="sm">
                                <Link href={billing_url}>
                                    {t('workspace.settings.usage.billing_cta')}
                                </Link>
                            </Button>
                        ) : null}
                    </>
                }
            />

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {kpis.map((k) => (
                    <div
                        key={k.label}
                        className="flex flex-col gap-1 rounded-lg border border-default bg-surface p-4"
                    >
                        <span className="text-label text-secondary">
                            {k.label}
                        </span>
                        <span className="text-h3 text-primary tabular">
                            {k.value}
                        </span>
                        {k.hint ? (
                            <span className="text-caption text-danger-text">
                                {k.hint}
                            </span>
                        ) : null}
                    </div>
                ))}
            </div>

            {empty ? (
                <EmptyState
                    icon={<BarChart3 />}
                    title={t('workspace.settings.usage.empty.title')}
                    description={t('workspace.settings.usage.empty.desc')}
                />
            ) : (
                <>
                    <section className="flex flex-col gap-4 rounded-lg border border-default bg-surface p-5">
                        <div className="flex flex-col gap-1">
                            <h2 className="text-h4 text-primary">
                                {t('workspace.settings.usage.daily.title')}
                            </h2>
                            <p className="text-body-sm text-secondary">
                                {t('workspace.settings.usage.daily.desc')}
                            </p>
                        </div>
                        <div
                            className="flex h-40 items-end gap-[2px] border-b border-subtle"
                            role="img"
                            aria-label={t(
                                'workspace.settings.usage.daily.title',
                            )}
                        >
                            {usage.daily.map((d) => (
                                <div
                                    key={d.day}
                                    className="min-w-0 flex-1 rounded-t-xs bg-brand transition-opacity hover:opacity-80"
                                    style={{
                                        height: `${Math.max(d.ai_replies ? 2 : 0, (d.ai_replies / maxDaily) * 100)}%`,
                                    }}
                                    title={`${formatDate(d.day, undefined, { withYear: false })}: ${formatNumber(d.ai_replies)}`}
                                />
                            ))}
                        </div>
                        <div className="flex justify-between text-caption text-tertiary">
                            <span>
                                {formatDate(
                                    usage.daily[0]?.day ?? usage.from,
                                    undefined,
                                    { withYear: false },
                                )}
                            </span>
                            <span>
                                {formatDate(
                                    usage.daily.at(-1)?.day ?? usage.to,
                                    undefined,
                                    { withYear: false },
                                )}
                            </span>
                        </div>
                    </section>

                    <section className="overflow-hidden rounded-lg border border-default bg-surface">
                        <header className="flex flex-col gap-1 px-5 py-4">
                            <h2 className="text-h4 text-primary">
                                {t(
                                    'workspace.settings.usage.by_provider.title',
                                )}
                            </h2>
                            <p className="text-body-sm text-secondary">
                                {t('workspace.settings.usage.by_provider.desc')}
                            </p>
                        </header>
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[640px] border-collapse">
                                <thead>
                                    <tr className="border-y border-default bg-subtle text-label-sm text-secondary">
                                        <th className="px-5 py-2.5 text-start">
                                            {t(
                                                'workspace.settings.usage.by_provider.provider',
                                            )}
                                        </th>
                                        <th className="px-3 py-2.5 text-end">
                                            {t(
                                                'workspace.settings.usage.by_provider.calls',
                                            )}
                                        </th>
                                        <th className="px-3 py-2.5 text-end">
                                            {t(
                                                'workspace.settings.usage.by_provider.replies',
                                            )}
                                        </th>
                                        <th className="px-3 py-2.5 text-end">
                                            {t(
                                                'workspace.settings.usage.by_provider.tokens',
                                            )}
                                        </th>
                                        <th className="px-3 py-2.5 text-end">
                                            {t(
                                                'workspace.settings.usage.by_provider.cost',
                                            )}
                                        </th>
                                        <th className="w-40 px-5 py-2.5 text-start">
                                            {t(
                                                'workspace.settings.usage.by_provider.share',
                                            )}
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {usage.by_provider.map((p) => {
                                        const share = Math.round(
                                            (p.cost_usd_micros / totalCost) *
                                                100,
                                        );

                                        return (
                                            <tr
                                                key={p.provider}
                                                className="border-b border-subtle text-body-sm text-primary last:border-b-0"
                                            >
                                                <td className="px-5 py-3 text-label">
                                                    {t(
                                                        `workspace.settings.usage.providers.${p.provider}`,
                                                    )}
                                                </td>
                                                <td className="px-3 py-3 text-end tabular">
                                                    {formatNumber(p.calls)}
                                                </td>
                                                <td className="px-3 py-3 text-end tabular">
                                                    {formatNumber(p.replies)}
                                                </td>
                                                <td className="px-3 py-3 text-end tabular">
                                                    {formatCompact(
                                                        p.input_tokens +
                                                            p.output_tokens,
                                                    )}
                                                </td>
                                                <td className="px-3 py-3 text-end tabular">
                                                    {usd(p.cost_usd_micros)}
                                                </td>
                                                <td className="px-5 py-3">
                                                    <div className="flex items-center gap-2">
                                                        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                                                            <span
                                                                className="block h-full rounded-full bg-accent"
                                                                style={{
                                                                    width: `${share}%`,
                                                                }}
                                                            />
                                                        </span>
                                                        <span className="w-10 text-end text-caption text-secondary tabular">
                                                            {formatNumber(
                                                                share,
                                                            )}
                                                            %
                                                        </span>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </section>

                    <section className="flex flex-col gap-3 rounded-lg border border-default bg-surface p-5">
                        <div className="flex flex-col gap-1">
                            <h2 className="text-h4 text-primary">
                                {t('workspace.settings.usage.by_purpose.title')}
                            </h2>
                            <p className="text-body-sm text-secondary">
                                {t('workspace.settings.usage.by_purpose.desc')}
                            </p>
                        </div>
                        <ul className="flex flex-col divide-y divide-subtle">
                            {usage.by_purpose.map((p) => (
                                <li
                                    key={p.purpose}
                                    className="flex items-center justify-between gap-3 py-2 text-body-sm"
                                >
                                    <span className="text-primary">
                                        {t(
                                            `workspace.settings.usage.purposes.${p.purpose}`,
                                        )}
                                    </span>
                                    <span className="text-secondary tabular">
                                        {formatNumber(p.calls)} ·{' '}
                                        {usd(p.cost_usd_micros)}
                                    </span>
                                </li>
                            ))}
                        </ul>
                        <p className="text-caption text-tertiary">
                            {t('workspace.settings.usage.cost_note')}
                        </p>
                    </section>
                </>
            )}
        </div>
    );
}

UsageSettings.layout = () => ({
    breadcrumbs: [
        {
            label: translate('workspace.settings.breadcrumb'),
            href: settingsHome.url(),
        },
        { label: translate('workspace.settings.usage.title') },
    ],
    settingsWide: true,
    settingsHideHeader: true,
});
