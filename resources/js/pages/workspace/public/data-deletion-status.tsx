import { Head, Link } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowLeft,
    CheckCircle2,
    CircleDashed,
    Clock,
    Loader2,
    SearchX,
} from 'lucide-react';
import type * as React from 'react';
import { Badge, Card } from '@/components/ui';
import { DeletionLookupForm } from '@/components/workspace/public/deletion-lookup';
import {
    DEFAULT_SUPPORT_EMAIL,
    PublicShell,
} from '@/components/workspace/public/site';
import { useLocale, useT } from '@/i18n';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { dataDeletion } from '@/routes/public';

type DeletionStatus = 'received' | 'processing' | 'completed' | 'failed';

/**
 * Props — rendered by CHANNELS' `data-deletion.status` (MetaWebhookController@status,
 * GET /data-deletion/status?code=…):
 * - `code`          the code from the query string, or null when empty
 * - `found`         whether a DataDeletionRequest has this confirmation code
 * - `status`        DataDeletionStatus value (received | processing | completed | failed) or null
 * - `completed`     convenience flag (status === completed)
 * - `requested_at`  ISO-8601, `completed_at` ISO-8601 or null
 * - `invalid` / `error` (optional) when the code fails validation or the lookup errors
 * - `support_email` (optional) — falls back to DEFAULT_SUPPORT_EMAIL
 */
type Props = {
    code: string | null;
    found: boolean;
    status: DeletionStatus | null;
    completed?: boolean;
    requested_at: string | null;
    completed_at: string | null;
    invalid?: boolean;
    error?: boolean;
    support_email?: string;
};

const STEPS = ['received', 'processing', 'completed'] as const;

/** Data deletion / Status — Figma 00 Public Site (33:99608 / 33:99665 / 33:99688 family). Ported from legacy L1. */
export default function DataDeletionStatus({
    code,
    found,
    status,
    requested_at,
    completed_at,
    invalid = false,
    error = false,
    support_email = DEFAULT_SUPPORT_EMAIL,
}: Props) {
    const t = useT();
    const locale = useLocale();
    const statusUrl =
        typeof window === 'undefined'
            ? '/data-deletion/status'
            : window.location.pathname;
    const k = (key: string) => t(`workspace.public.deletion_status.${key}`);

    return (
        <PublicShell supportEmail={support_email}>
            <Head title={k('title')}>
                <meta name="robots" content="noindex, nofollow" />
            </Head>
            <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 pt-12 pb-20 sm:px-6 lg:pt-16">
                <Link
                    href={dataDeletion.url()}
                    className="inline-flex w-fit items-center gap-1.5 text-label text-secondary hover:text-primary"
                >
                    <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
                    {k('back')}
                </Link>
                <header className="flex flex-col gap-2">
                    <h1 className="text-h1 text-primary">{k('title')}</h1>
                    <p className="text-body-lg text-secondary">
                        {k('description')}
                    </p>
                </header>

                <Card elevation="raised" className="p-6 sm:p-7">
                    {found && status ? (
                        <div className="flex flex-col gap-6">
                            <div className="flex flex-wrap items-start justify-between gap-4">
                                <div className="flex flex-col gap-1">
                                    <span className="text-caption text-tertiary">
                                        {k('code_label')}
                                    </span>
                                    <span className="font-mono text-h4 tracking-wider text-primary">
                                        {code}
                                    </span>
                                </div>
                                <Badge
                                    tone={
                                        status === 'completed'
                                            ? 'success'
                                            : status === 'failed'
                                              ? 'danger'
                                              : 'brand'
                                    }
                                    icon={
                                        status === 'completed' ? (
                                            <CheckCircle2 />
                                        ) : status === 'failed' ? (
                                            <AlertTriangle />
                                        ) : status === 'processing' ? (
                                            <Loader2 className="animate-spin" />
                                        ) : (
                                            <Clock />
                                        )
                                    }
                                >
                                    {k(`statuses.${status}`)}
                                </Badge>
                            </div>
                            <Progress
                                status={status}
                                label={k('title')}
                                t={k}
                            />
                            <p className="text-body text-secondary">
                                {k(`status_help.${status}`)}
                            </p>
                            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 border-t border-subtle pt-4 text-body-sm">
                                <dt className="text-tertiary">
                                    {k('requested_at')}
                                </dt>
                                <dd className="text-primary">
                                    {requested_at
                                        ? formatDateTime(requested_at, locale)
                                        : '—'}
                                </dd>
                                {completed_at ? (
                                    <>
                                        <dt className="text-tertiary">
                                            {k('completed_at')}
                                        </dt>
                                        <dd className="text-primary">
                                            {formatDateTime(
                                                completed_at,
                                                locale,
                                            )}
                                        </dd>
                                    </>
                                ) : null}
                            </dl>
                        </div>
                    ) : (
                        <div className="flex flex-col gap-5">
                            {code && error ? (
                                <Notice
                                    tone="danger"
                                    icon={<AlertTriangle />}
                                    title={k('error')}
                                />
                            ) : code && invalid ? (
                                <Notice
                                    tone="warning"
                                    icon={<AlertTriangle />}
                                    title={k('invalid')}
                                />
                            ) : code ? (
                                <Notice
                                    tone="warning"
                                    icon={<SearchX />}
                                    title={k('not_found.title')}
                                    body={k('not_found.description')}
                                />
                            ) : (
                                <p className="text-body text-secondary">
                                    {k('empty')}
                                </p>
                            )}
                            <DeletionLookupForm
                                statusUrl={statusUrl}
                                defaultCode={code}
                                compact
                            />
                        </div>
                    )}
                </Card>

                {found ? (
                    <Card elevation="xs" className="p-5">
                        <p className="mb-3 text-label-lg text-primary">
                            {k('lookup_another')}
                        </p>
                        <DeletionLookupForm statusUrl={statusUrl} compact />
                    </Card>
                ) : null}

                <p className="text-body-sm text-tertiary">
                    <a
                        href={`mailto:${support_email}`}
                        className="font-medium text-link underline-offset-4 hover:underline"
                    >
                        {support_email}
                    </a>
                </p>
            </div>
        </PublicShell>
    );
}

function Progress({
    status,
    label,
    t,
}: {
    status: DeletionStatus;
    label: string;
    t: (k: string) => string;
}) {
    const failed = status === 'failed';
    const current = failed
        ? 1
        : STEPS.indexOf(status as (typeof STEPS)[number]);

    return (
        <ol className="grid grid-cols-3 gap-2" aria-label={label}>
            {STEPS.map((s, i) => {
                const done = !failed && i <= current;

                return (
                    <li
                        key={s}
                        className="flex flex-col gap-2"
                        aria-current={
                            !failed && i === current ? 'step' : undefined
                        }
                    >
                        <span
                            className={cn(
                                'h-1.5 rounded-full',
                                done
                                    ? status === 'completed'
                                        ? 'bg-success'
                                        : 'bg-brand'
                                    : failed && i === 1
                                      ? 'bg-danger'
                                      : 'bg-muted',
                            )}
                        />
                        <span
                            className={cn(
                                'flex items-center gap-1.5 text-caption',
                                done ? 'text-primary' : 'text-tertiary',
                            )}
                        >
                            {done ? (
                                <CheckCircle2
                                    className="size-3.5"
                                    aria-hidden
                                />
                            ) : (
                                <CircleDashed
                                    className="size-3.5"
                                    aria-hidden
                                />
                            )}
                            {t(`statuses.${s}`)}
                        </span>
                    </li>
                );
            })}
        </ol>
    );
}

function Notice({
    tone,
    icon,
    title,
    body,
}: {
    tone: 'warning' | 'danger';
    icon: React.ReactNode;
    title: string;
    body?: string;
}) {
    return (
        <div
            role={tone === 'danger' ? 'alert' : 'status'}
            className={cn(
                'flex items-start gap-3 rounded-lg px-4 py-3',
                tone === 'danger'
                    ? 'bg-danger-subtle text-danger-text'
                    : 'bg-warning-subtle text-warning-text',
            )}
        >
            <span className="mt-0.5 [&_svg]:size-[18px]">{icon}</span>
            <div className="flex flex-col gap-0.5">
                <p className="text-label-lg">{title}</p>
                {body ? <p className="text-body-sm">{body}</p> : null}
            </div>
        </div>
    );
}
