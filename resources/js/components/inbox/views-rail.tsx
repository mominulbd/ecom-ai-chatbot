import { Link } from '@inertiajs/react';
import {
    AlertTriangle,
    Bot,
    CheckCircle2,
    Circle,
    Clock,
    Inbox,
    MessageSquareText,
    PanelLeftClose,
    User,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Avatar, ChannelLogo } from '@/components/ui';
import { useT } from '@/i18n';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { index as commentsIndex } from '@/routes/inbox/comments';
import type { InboxCounts, InboxFilters, Member } from './types';

const VIEWS: { key: string; icon: LucideIcon }[] = [
    { key: 'all', icon: Inbox },
    { key: 'mine', icon: User },
    { key: 'unassigned', icon: Circle },
    { key: 'needs_human', icon: AlertTriangle },
    { key: 'ai', icon: Bot },
    { key: 'pending', icon: Clock },
    { key: 'resolved', icon: CheckCircle2 },
];

const CHANNELS = ['messenger', 'instagram', 'whatsapp'] as const;

function RailItem({
    active,
    icon,
    label,
    count,
    onClick,
    href,
    muted,
}: {
    active?: boolean;
    icon: React.ReactNode;
    label: React.ReactNode;
    count?: number | null;
    onClick?: () => void;
    href?: string;
    muted?: boolean;
}) {
    const cls = cn(
        'relative flex h-9 w-full items-center gap-2.5 rounded-md px-2 text-start text-body text-primary transition-colors hover:bg-hover',
        active &&
            'bg-brand-subtle text-brand-text before:absolute before:-start-2 before:top-1.5 before:bottom-1.5 before:w-[3px] before:rounded-full before:bg-brand',
        muted && 'text-tertiary',
    );
    const body = (
        <>
            <span className="flex size-5 shrink-0 items-center justify-center [&_svg]:size-[18px]">
                {icon}
            </span>
            <span className="min-w-0 flex-1 truncate">{label}</span>
            {count != null && count > 0 ? (
                <span
                    className={cn(
                        'inline-flex h-5 min-w-6 items-center justify-center rounded-full px-1.5 text-label-sm tabular',
                        active
                            ? 'bg-brand text-on-brand'
                            : 'bg-subtle text-secondary',
                    )}
                >
                    {formatNumber(count)}
                </span>
            ) : null}
        </>
    );

    return href ? (
        <Link href={href} className={cls}>
            {body}
        </Link>
    ) : (
        <button
            type="button"
            onClick={onClick}
            className={cls}
            aria-current={active ? 'page' : undefined}
        >
            {body}
        </button>
    );
}

function Section({
    title,
    children,
}: {
    title: React.ReactNode;
    children: React.ReactNode;
}) {
    return (
        <div className="flex flex-col gap-0.5">
            <div className="px-2 pt-4 pb-1.5 text-label-sm text-tertiary">
                {title}
            </div>
            {children}
        </div>
    );
}

/** Inbox views rail (Figma 04 Inbox, 200 px): views with counts, channels, team load. */
export function ViewsRail({
    filters,
    counts,
    members,
    onChange,
    onCollapse,
}: {
    filters: InboxFilters;
    counts: InboxCounts | undefined;
    members: Member[];
    onChange: (next: InboxFilters) => void;
    onCollapse?: () => void;
}) {
    const t = useT();
    const view = filters.view ?? 'all';

    return (
        <nav
            aria-label={t('inbox.rail.views')}
            className="flex h-full w-[200px] shrink-0 flex-col overflow-y-auto border-e border-default bg-surface px-3 pt-5 pb-4"
        >
            <div className="flex items-center justify-between px-2 pb-1">
                <h1 className="text-h4 text-primary">{t('inbox.title')}</h1>
                {onCollapse ? (
                    <button
                        type="button"
                        onClick={onCollapse}
                        aria-label={t('inbox.rail.collapse')}
                        className="rounded-md p-1 text-secondary hover:bg-hover"
                    >
                        <PanelLeftClose className="size-[18px]" />
                    </button>
                ) : null}
            </div>
            <Section title={t('inbox.rail.views')}>
                {VIEWS.map(({ key, icon: Icon }) => (
                    <RailItem
                        key={key}
                        active={
                            view === key &&
                            !filters.channel &&
                            !filters.assignee_id
                        }
                        icon={<Icon />}
                        label={t(`inbox.views.${key}`)}
                        count={
                            key === 'resolved'
                                ? null
                                : (counts?.[key as keyof InboxCounts] as
                                      | number
                                      | undefined)
                        }
                        onClick={() => onChange({ view: key, q: filters.q })}
                    />
                ))}
            </Section>
            <Section title={t('inbox.rail.channels')}>
                {CHANNELS.map((ch) => (
                    <RailItem
                        key={ch}
                        active={filters.channel === ch}
                        icon={
                            <ChannelLogo channel={ch} size={18} plate={false} />
                        }
                        label={t(`inbox.channel.${ch}`)}
                        count={counts?.channels?.[ch]}
                        onClick={() => onChange({ view: 'all', channel: ch })}
                    />
                ))}
                <RailItem
                    icon={<MessageSquareText />}
                    label={t('inbox.rail.comments')}
                    count={counts?.comments}
                    href={commentsIndex.url()}
                />
            </Section>
            {members.length > 0 ? (
                <Section title={t('inbox.rail.team')}>
                    {members.map((m) => (
                        <RailItem
                            key={m.user_id}
                            active={filters.assignee_id === m.user_id}
                            icon={
                                <Avatar
                                    name={m.name}
                                    src={m.avatar_url}
                                    size="xs"
                                    status={m.availability}
                                />
                            }
                            label={m.name}
                            count={m.open_count}
                            onClick={() =>
                                onChange({
                                    view: 'all',
                                    assignee_id: m.user_id,
                                })
                            }
                        />
                    ))}
                </Section>
            ) : null}
        </nav>
    );
}
