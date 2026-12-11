import { Head, Link, usePage } from '@inertiajs/react';
import type { LucideIcon } from 'lucide-react';
import {
    BarChart3,
    Bell,
    ChevronRight,
    CircleAlert,
    CreditCard,
    Globe,
    Languages,
    Package,
    Search,
    ShieldCheck,
    Store,
    Truck,
    UserRound,
    UsersRound,
    Zap,
} from 'lucide-react';
import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import type { BadgeTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Progress } from '@/components/ui/progress';
import { SearchInput } from '@/components/ui/search-input';
import type {
    SettingsAbilities,
    WorkspaceSettings,
} from '@/components/workspace/settings/types';
import { t as translate, useT } from '@/i18n';
import { formatPercent } from '@/lib/format';
import { cn } from '@/lib/utils';
import { edit as editPaymentMethods } from '@/routes/billing/payment-methods';
import { index as couriersIndex } from '@/routes/couriers';
import { edit as editProfile } from '@/routes/profile';
import { index as settingsHome, usage } from '@/routes/workspace/settings';
import { edit as editBusiness } from '@/routes/workspace/settings/business';
import { edit as editData } from '@/routes/workspace/settings/data';
import { edit as editNotifications } from '@/routes/workspace/settings/notifications';
import { edit as editRegion } from '@/routes/workspace/settings/region';
import { edit as editWorkspace } from '@/routes/workspace/settings/workspace';
import type { SharedProps } from '@/types';

type Check = { key: string; done: boolean; href: string | null };

type Props = {
    settings: WorkspaceSettings;
    overview: {
        completeness: {
            percent: number;
            done: number;
            total: number;
            checks: Check[];
        };
        stats: {
            channels: number;
            broken_channels: number;
            members: number;
            products: number;
            knowledge: number;
            district: string | null;
            ui_locale: string;
            timezone: string;
            digits: string;
        };
        links: Record<string, string | null>;
    };
    notifications: { enabled_events: number; total_events: number };
    can: SettingsAbilities;
};

type CardDef = {
    key: string;
    icon: LucideIcon;
    href: string | null;
    desc: string;
    badge?: { label: string; tone: BadgeTone; dot?: boolean } | null;
    soon?: boolean;
};

const BUSINESS_CHECKS = [
    'business_name',
    'logo',
    'business_type',
    'phone',
    'address',
];

/** Settings home — Figma 15 Settings / Home 87:8142. */
export default function SettingsIndex({
    settings,
    overview,
    notifications,
}: Props) {
    const t = useT();
    const page = usePage<SharedProps>();
    const user = page.props.auth.user;
    const [query, setQuery] = React.useState('');
    const { completeness, stats, links } = overview;

    const checkDone = (key: string) =>
        completeness.checks.find((c) => c.key === key)?.done ?? false;
    const businessComplete = BUSINESS_CHECKS.every(checkDone);
    const todos = completeness.checks.filter((c) => !c.done);

    const languageLabel = settings.default_locale === 'en' ? 'English' : 'বাংলা';
    const digitsLabel =
        settings.region.digits === 'latin'
            ? t('workspace.settings.region.preview.digits_latin')
            : settings.region.digits === 'bn'
              ? t('workspace.settings.region.preview.digits_bn')
              : t('workspace.settings.region.digits.auto');

    const groups: { key: string; cards: CardDef[] }[] = [
        {
            key: 'business',
            cards: [
                {
                    key: 'business',
                    icon: Store,
                    href: editBusiness.url(),
                    desc: t('workspace.settings.home.cards.business.desc'),
                    badge: businessComplete
                        ? {
                              label: t(
                                  'workspace.settings.home.badges.complete',
                              ),
                              tone: 'success',
                              dot: true,
                          }
                        : {
                              label: t(
                                  'workspace.settings.home.badges.incomplete',
                              ),
                              tone: 'warning',
                              dot: true,
                          },
                },
                {
                    key: 'workspace',
                    icon: Globe,
                    href: editWorkspace.url(),
                    desc: t('workspace.settings.home.cards.workspace.desc'),
                    badge: { label: settings.slug, tone: 'neutral' },
                },
                {
                    key: 'region',
                    icon: Languages,
                    href: editRegion.url(),
                    desc: t('workspace.settings.home.cards.region.desc', {
                        language: languageLabel,
                        timezone: t(
                            `workspace.settings.region.timezones.${settings.timezone}`,
                        ),
                        digits: digitsLabel,
                    }),
                    badge: { label: languageLabel, tone: 'neutral' },
                },
            ],
        },
        {
            key: 'orders',
            cards: [
                {
                    key: 'couriers',
                    icon: Truck,
                    href: couriersIndex.url(),
                    desc: t('workspace.settings.home.cards.couriers.desc'),
                },
                {
                    key: 'payments',
                    icon: CreditCard,
                    href: editPaymentMethods.url(),
                    desc: t('workspace.settings.home.cards.payments.desc'),
                },
                {
                    key: 'orders',
                    icon: Package,
                    href: null,
                    desc: t('workspace.settings.home.cards.orders.desc'),
                    soon: true,
                },
            ],
        },
        {
            key: 'inbox_team',
            cards: [
                {
                    key: 'notifications',
                    icon: Bell,
                    href: editNotifications.url(),
                    desc: t(
                        'workspace.settings.home.cards.notifications.desc',
                        {
                            count: notifications.enabled_events,
                        },
                    ),
                    badge: {
                        label: t('workspace.settings.home.badges.on'),
                        tone: 'success',
                        dot: true,
                    },
                },
                {
                    key: 'team',
                    icon: UsersRound,
                    href: links.team ?? null,
                    desc: t('workspace.settings.home.cards.team.desc', {
                        count: stats.members,
                    }),
                    badge: {
                        label: t('workspace.settings.home.badges.seats', {
                            count: stats.members,
                        }),
                        tone: 'neutral',
                    },
                },
                {
                    key: 'usage',
                    icon: BarChart3,
                    href: usage.url(),
                    desc: t('workspace.settings.home.cards.usage.desc'),
                },
            ],
        },
        {
            key: 'security',
            cards: [
                {
                    key: 'integrations',
                    icon: Zap,
                    href: null,
                    desc: t('workspace.settings.home.cards.integrations.desc'),
                    soon: true,
                },
                {
                    key: 'profile_security',
                    icon: UserRound,
                    href: editProfile.url(),
                    desc: t(
                        'workspace.settings.home.cards.profile_security.desc',
                    ),
                    badge: user?.two_factor_enabled
                        ? {
                              label: t(
                                  'workspace.settings.home.badges.secured',
                              ),
                              tone: 'success',
                              dot: true,
                          }
                        : {
                              label: t(
                                  'workspace.settings.home.badges.two_fa_off',
                              ),
                              tone: 'warning',
                              dot: true,
                          },
                },
                {
                    key: 'data_privacy',
                    icon: ShieldCheck,
                    href: editData.url(),
                    desc: t('workspace.settings.home.cards.data_privacy.desc'),
                },
            ],
        },
    ];

    const q = query.trim().toLowerCase();
    const filtered = groups
        .map((g) => ({
            ...g,
            cards: g.cards.filter(
                (c) =>
                    !q ||
                    `${t(`workspace.settings.home.cards.${c.key}.title`)} ${c.desc}`
                        .toLowerCase()
                        .includes(q),
            ),
        }))
        .filter((g) => g.cards.length);

    return (
        <>
            <Head title={t('workspace.settings.home.title')} />

            <header className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between lg:gap-6">
                <div className="flex min-w-0 flex-col gap-1">
                    <h1 className="text-h2 text-primary sm:text-h1">
                        {t('workspace.settings.home.title')}
                    </h1>
                    <p className="text-body text-secondary">
                        {t('workspace.settings.home.description', {
                            name: settings.name,
                        })}
                    </p>
                </div>
                <SearchInput
                    containerClassName="lg:w-[300px] lg:shrink-0"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onClear={() => setQuery('')}
                    placeholder={t(
                        'workspace.settings.home.search_placeholder',
                    )}
                    aria-label={t('workspace.settings.home.search_placeholder')}
                    shortcut
                />
            </header>

            <section className="flex flex-col gap-5 rounded-lg border border-default bg-surface p-5 md:flex-row md:items-center md:gap-6">
                <div className="flex shrink-0 flex-col gap-3 md:w-60">
                    <p className="text-label text-secondary">
                        {t('workspace.settings.home.completeness')}
                    </p>
                    <p className="flex items-baseline gap-2">
                        <span className="text-h1 text-primary tabular">
                            {formatPercent(completeness.percent)}
                        </span>
                        <span className="text-caption text-secondary">
                            ·{' '}
                            {t('workspace.settings.home.completeness_of', {
                                done: completeness.done,
                                total: completeness.total,
                            })}
                        </span>
                    </p>
                    <Progress
                        value={completeness.percent}
                        size="sm"
                        aria-label={t('workspace.settings.home.completeness')}
                    />
                </div>
                <div
                    className="hidden self-stretch border-s border-default md:block"
                    aria-hidden
                />
                <div className="flex min-w-0 flex-1 flex-col gap-2.5">
                    <p className="text-label-lg text-primary">
                        {todos.length
                            ? t('workspace.settings.home.todo_title', {
                                  count: todos.length,
                              })
                            : t('workspace.settings.home.all_done')}
                    </p>
                    <ul className="flex flex-col gap-2">
                        {todos.slice(0, 3).map((c) => (
                            <li key={c.key} className="flex items-start gap-2">
                                <CircleAlert
                                    className="mt-0.5 size-4 shrink-0 text-warning"
                                    aria-hidden
                                />
                                <span className="min-w-0 flex-1 text-body-sm text-secondary">
                                    {t(
                                        `workspace.settings.home.checks.${c.key}`,
                                    )}
                                </span>
                                {c.href ? (
                                    <Link
                                        href={c.href}
                                        className="shrink-0 text-label-sm text-link hover:underline"
                                    >
                                        {t('workspace.settings.home.fix')}
                                    </Link>
                                ) : null}
                            </li>
                        ))}
                    </ul>
                </div>
            </section>

            {filtered.length === 0 ? (
                <EmptyState
                    icon={<Search />}
                    title={t('workspace.settings.home.no_results', {
                        q: query,
                    })}
                />
            ) : (
                filtered.map((group) => (
                    <section key={group.key} className="flex flex-col gap-3">
                        <h2 className="text-overline text-tertiary text-overline-case">
                            {t(`workspace.settings.home.groups.${group.key}`)}
                        </h2>
                        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                            {group.cards.map((card) => (
                                <CategoryCard key={card.key} card={card} />
                            ))}
                        </div>
                    </section>
                ))
            )}

            <div className="flex flex-col gap-3 rounded-lg border border-default bg-subtle px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                    <CreditCard
                        className="size-5 shrink-0 text-secondary"
                        aria-hidden
                    />
                    <p className="text-body-sm text-secondary">
                        {t('workspace.settings.home.billing_strip')}
                    </p>
                </div>
                {links.billing ? (
                    <Button asChild variant="secondary" size="sm">
                        <Link href={links.billing}>
                            {t('workspace.settings.home.billing_cta')}
                        </Link>
                    </Button>
                ) : null}
            </div>
        </>
    );
}

function CategoryCard({ card }: { card: CardDef }) {
    const t = useT();
    const Icon = card.icon;
    const inner = (
        <>
            <div className="flex items-start justify-between gap-2">
                <span
                    className={cn(
                        'flex size-9 items-center justify-center rounded-md',
                        card.soon
                            ? 'bg-subtle text-tertiary'
                            : 'bg-brand-subtle text-brand-text',
                    )}
                >
                    <Icon className="size-5" aria-hidden />
                </span>
                {card.soon ? (
                    <Badge tone="neutral" size="sm">
                        {t('workspace.settings.coming_soon')}
                    </Badge>
                ) : card.badge ? (
                    <Badge
                        tone={card.badge.tone}
                        size="sm"
                        dot={card.badge.dot}
                    >
                        {card.badge.label}
                    </Badge>
                ) : null}
            </div>
            <div className="flex items-center justify-between gap-2">
                <h3
                    className={cn(
                        'text-title',
                        card.soon ? 'text-secondary' : 'text-primary',
                    )}
                >
                    {t(`workspace.settings.home.cards.${card.key}.title`)}
                </h3>
                {card.href ? (
                    <ChevronRight
                        className="size-4 shrink-0 text-secondary rtl:rotate-180"
                        aria-hidden
                    />
                ) : null}
            </div>
            <p className="text-body-sm text-secondary">{card.desc}</p>
        </>
    );
    const classes =
        'flex min-h-[150px] flex-col gap-3 rounded-lg border border-default bg-surface p-4 text-start transition-colors';

    return card.href ? (
        <Link
            href={card.href}
            className={cn(
                classes,
                'outline-none hover:border-hover hover:shadow-xs focus-visible:shadow-focus',
            )}
        >
            {inner}
        </Link>
    ) : (
        <div className={cn(classes, 'opacity-80')} aria-disabled>
            {inner}
        </div>
    );
}

SettingsIndex.layout = () => ({
    breadcrumbs: [
        {
            label: translate('workspace.settings.breadcrumb'),
            href: settingsHome.url(),
        },
        { label: translate('workspace.settings.nav.home') },
    ],
    settingsWide: true,
    settingsHideHeader: true,
});
