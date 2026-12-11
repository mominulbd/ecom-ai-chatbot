import { Link } from '@inertiajs/react';
import {
    BookOpen,
    CheckCircle2,
    ChevronRight,
    Circle,
    Clock,
    MessageCircle,
    Play,
    Video,
} from 'lucide-react';
import * as React from 'react';
import { Badge, Button, Card } from '@/components/ui';
import { useLocale, useT } from '@/i18n';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { PATHS } from './types';
import type { DashboardSetup } from './types';

/**
 * Setup checklist — Figma 33:97930 (Local/Checklist Item 33:13105): brand-tinted header with progress +
 * "start in 5 minutes" video tile, rows Done / Current (highlighted, primary CTA) / Todo.
 */
export function SetupChecklist({ setup }: { setup: DashboardSetup }) {
    const t = useT();
    const current = setup.steps.find((s) => !s.done);
    const minutesLeft = setup.steps
        .filter((s) => !s.done)
        .reduce((sum, s) => sum + s.minutes, 0);
    const pct = Math.round((setup.completed / Math.max(1, setup.total)) * 100);

    return (
        <Card
            elevation="xs"
            className="min-w-0 flex-1 gap-0 overflow-hidden p-0"
        >
            <div className="flex flex-col gap-4 border-b border-default bg-brand-subtle/60 p-5 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <div className="flex items-center gap-3">
                        <h2 className="text-h4 text-primary">
                            {t('workspace.dashboard.setup.title')}
                        </h2>
                        <span className="text-label-sm text-brand-text">
                            {t('workspace.dashboard.setup.progress', {
                                done: setup.completed,
                                total: setup.total,
                            })}
                        </span>
                    </div>
                    <p className="text-body-sm text-secondary">
                        {t('workspace.dashboard.setup.remaining', {
                            minutes: minutesLeft,
                        })}
                    </p>
                    <div
                        className="h-2 w-full overflow-hidden rounded-full bg-muted"
                        role="progressbar"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={pct}
                        aria-label={t('workspace.dashboard.setup.title')}
                    >
                        <div
                            className="h-full rounded-full bg-brand"
                            style={{ width: `${pct}%` }}
                        />
                    </div>
                </div>
                <Link
                    href={PATHS.tutorials}
                    className="flex shrink-0 items-center gap-3 rounded-lg border border-default bg-surface p-2 pe-3 outline-none hover:bg-hover focus-visible:shadow-focus"
                >
                    <span className="flex h-14 w-24 items-center justify-center rounded-md bg-inverse">
                        <span className="flex size-7 items-center justify-center rounded-full bg-surface text-brand">
                            <Play
                                className="size-3.5 fill-current"
                                aria-hidden
                            />
                        </span>
                    </span>
                    <span className="flex flex-col gap-0.5">
                        <span className="text-label text-primary">
                            {t('workspace.dashboard.setup.video_title')}
                        </span>
                        <span className="text-caption text-secondary">
                            {t('workspace.dashboard.setup.video_meta')}
                        </span>
                    </span>
                </Link>
            </div>
            <ol className="flex flex-col">
                {setup.steps.map((step) => {
                    const isCurrent = step.key === current?.key;

                    return (
                        <li
                            key={step.key}
                            className={cn(
                                'flex items-center gap-3 px-5 py-4',
                                isCurrent && 'bg-subtle',
                            )}
                            aria-current={isCurrent ? 'step' : undefined}
                        >
                            {step.done ? (
                                <CheckCircle2
                                    className="size-5 shrink-0 text-success"
                                    aria-hidden
                                />
                            ) : (
                                <Circle
                                    className={cn(
                                        'size-5 shrink-0',
                                        isCurrent
                                            ? 'text-brand'
                                            : 'text-tertiary',
                                    )}
                                    aria-hidden
                                />
                            )}
                            <div className="flex min-w-0 flex-1 flex-col gap-1">
                                <span
                                    className={cn(
                                        'text-body',
                                        step.done
                                            ? 'text-secondary'
                                            : 'text-primary',
                                        isCurrent && 'font-medium',
                                    )}
                                >
                                    {t(
                                        `workspace.dashboard.setup.steps.${step.key}`,
                                    )}
                                    {step.optional && !step.done ? (
                                        <span className="ms-2 text-caption text-tertiary">
                                            (
                                            {t(
                                                'workspace.dashboard.setup.optional',
                                            )}
                                            )
                                        </span>
                                    ) : null}
                                </span>
                                <span className="flex flex-wrap items-center gap-1 text-caption text-secondary">
                                    <Clock className="size-3.5" aria-hidden />
                                    {t('workspace.dashboard.setup.minutes', {
                                        count: step.minutes,
                                    })}
                                    <span aria-hidden>·</span>
                                    <Link
                                        href={
                                            step.tutorial_slug
                                                ? `${PATHS.tutorials}?video=${step.tutorial_slug}`
                                                : PATHS.tutorials
                                        }
                                        className="inline-flex items-center gap-1 rounded-xs text-link outline-none hover:underline focus-visible:shadow-focus"
                                    >
                                        <Play
                                            className="size-3 fill-current"
                                            aria-hidden
                                        />
                                        {t(
                                            'workspace.dashboard.setup.watch_how',
                                        )}
                                    </Link>
                                </span>
                            </div>
                            {step.done ? (
                                <Badge tone="success" size="sm">
                                    {t('workspace.dashboard.setup.done')}
                                </Badge>
                            ) : (
                                <Button
                                    asChild
                                    size="sm"
                                    variant={
                                        isCurrent ? 'primary' : 'secondary'
                                    }
                                >
                                    <Link href={step.href}>
                                        {t('workspace.dashboard.setup.start')}
                                    </Link>
                                </Button>
                            )}
                        </li>
                    );
                })}
            </ol>
        </Card>
    );
}

/** Help card + plan card beside the checklist (Figma 33:97930 right column). */
export function SetupAside({
    plan,
    limit,
    used,
}: {
    plan: string;
    limit: number;
    used: number;
}) {
    const t = useT();
    const locale = useLocale();
    const help: {
        icon: React.ReactNode;
        title: string;
        meta: string;
        href: string;
    }[] = [
        {
            icon: <MessageCircle />,
            title: t('workspace.dashboard.setup.help.whatsapp'),
            meta: t('workspace.dashboard.setup.help.whatsapp_meta'),
            href: 'https://wa.me/8801700000000',
        },
        {
            icon: <Video />,
            title: t('workspace.dashboard.setup.help.tutorials'),
            meta: t('workspace.dashboard.setup.help.tutorials_meta'),
            href: PATHS.tutorials,
        },
        {
            icon: <BookOpen />,
            title: t('workspace.dashboard.setup.help.center'),
            meta: t('workspace.dashboard.setup.help.center_meta'),
            href: PATHS.tutorials,
        },
    ];

    return (
        <div className="flex w-full shrink-0 flex-col gap-4 lg:w-[368px]">
            <Card elevation="xs">
                <div className="flex flex-col gap-0.5">
                    <h2 className="text-title text-primary">
                        {t('workspace.dashboard.setup.help.title')}
                    </h2>
                    <p className="text-caption text-secondary">
                        {t('workspace.dashboard.setup.help.description')}
                    </p>
                </div>
                <ul className="flex flex-col">
                    {help.map((h) => (
                        <li key={h.title}>
                            <a
                                href={h.href}
                                className="flex items-center gap-3 rounded-md py-2 outline-none hover:bg-hover focus-visible:shadow-focus"
                                {...(h.href.startsWith('http')
                                    ? { target: '_blank', rel: 'noreferrer' }
                                    : {})}
                            >
                                <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-brand-subtle text-brand-text [&_svg]:size-4">
                                    {h.icon}
                                </span>
                                <span className="flex min-w-0 flex-1 flex-col">
                                    <span className="text-label-lg text-primary">
                                        {h.title}
                                    </span>
                                    <span className="truncate text-caption text-secondary">
                                        {h.meta}
                                    </span>
                                </span>
                                <ChevronRight
                                    className="size-4 text-secondary rtl:rotate-180"
                                    aria-hidden
                                />
                            </a>
                        </li>
                    ))}
                </ul>
            </Card>
            <Card elevation="xs" className="bg-brand-subtle/60">
                <div className="flex flex-col gap-0.5">
                    <h2 className="text-title text-primary">
                        {t('workspace.dashboard.setup.plan.title', {
                            plan: t(`workspace.dashboard.plans.${plan}`),
                        })}
                    </h2>
                    <p className="text-caption text-secondary">
                        {t('workspace.dashboard.setup.plan.meta', {
                            limit: formatNumber(limit, locale),
                        })}
                    </p>
                </div>
                <div className="flex flex-col gap-2">
                    <span className="flex items-center justify-between text-label text-primary">
                        {t('workspace.dashboard.setup.plan.replies')}
                        <span className="text-caption text-secondary tabular">
                            {formatNumber(used, locale)} /{' '}
                            {formatNumber(limit, locale)}
                        </span>
                    </span>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                        <div
                            className="h-full rounded-full bg-brand"
                            style={{
                                width: `${Math.min(100, (used / Math.max(1, limit)) * 100)}%`,
                            }}
                        />
                    </div>
                </div>
                <Button asChild variant="secondary" size="sm" block>
                    <Link href={PATHS.billing}>
                        {t('workspace.dashboard.setup.plan.see_plans')}
                    </Link>
                </Button>
            </Card>
        </div>
    );
}
