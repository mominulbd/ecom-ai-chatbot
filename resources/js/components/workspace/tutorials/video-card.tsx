import { Link } from '@inertiajs/react';
import type { LucideIcon } from 'lucide-react';
import {
    Bot,
    CheckCircle2,
    Clock,
    CreditCard,
    Home,
    LifeBuoy,
    MessageCircle,
    Package,
    Play,
    Truck,
    UsersRound,
    Zap,
} from 'lucide-react';
import { useT } from '@/i18n';
import { localizeDigits } from '@/lib/format';
import { cn } from '@/lib/utils';
import { show } from '@/routes/workspace/tutorials';
import type { Tutorial } from './types';

export const CATEGORY_ICONS: Record<string, LucideIcon> = {
    getting_started: Home,
    channels: MessageCircle,
    ai_assistant: Bot,
    products: Package,
    orders_delivery: Truck,
    team_inbox: UsersRound,
    automations: Zap,
    billing: CreditCard,
    troubleshooting: LifeBuoy,
};

/** "4:20" / "৪:২০" from seconds. */
export function formatVideoLength(seconds: number): string {
    const s = Math.max(0, Math.round(seconds));

    return localizeDigits(
        `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`,
    );
}

/**
 * Video Card — Figma 16 local component 33:2196 (Not started / In progress / Completed): dark 16:9 poster with
 * category tile, play button, duration chip and a progress line; category caption, title and watch state below.
 */
export function VideoCard({
    tutorial,
    className,
}: {
    tutorial: Tutorial;
    className?: string;
}) {
    const t = useT();
    const Icon = CATEGORY_ICONS[tutorial.category] ?? Play;
    const { progress } = tutorial;
    const inProgress = !progress.completed && progress.position_sec > 0;

    return (
        <Link
            href={show.url(tutorial.slug)}
            aria-label={t('workspace.tutorials.card.play', {
                title: tutorial.title,
            })}
            className={cn(
                'group flex flex-col overflow-hidden rounded-lg border border-default bg-surface transition-shadow outline-none hover:shadow-md focus-visible:shadow-focus',
                className,
            )}
        >
            <div className="dark relative aspect-[16/9] bg-canvas">
                {tutorial.thumbnail_url ? (
                    <img
                        src={tutorial.thumbnail_url}
                        alt=""
                        className="absolute inset-0 size-full object-cover"
                        loading="lazy"
                    />
                ) : null}
                <span className="absolute start-3 top-3 flex size-8 items-center justify-center rounded-md bg-brand text-on-brand">
                    <Icon className="size-4" aria-hidden />
                </span>
                {tutorial.is_new ? (
                    <span className="absolute end-3 top-3 rounded-full bg-surface px-2 py-0.5 text-label-sm text-brand-text">
                        {t('workspace.tutorials.card.new')}
                    </span>
                ) : null}
                <span className="absolute inset-0 m-auto flex size-11 items-center justify-center rounded-full bg-[var(--color-white)] text-[var(--color-ink-950)] transition-transform group-hover:scale-105">
                    <Play className="ms-0.5 size-5" aria-hidden />
                </span>
                <span className="absolute end-3 bottom-3 rounded-sm bg-[var(--color-white)] px-1.5 py-0.5 font-mono-id text-label-sm text-[var(--color-ink-950)]">
                    {formatVideoLength(tutorial.duration_sec)}
                </span>
                {progress.completed || inProgress ? (
                    <span className="absolute inset-x-0 bottom-0 h-1 bg-muted">
                        <span
                            className={cn(
                                'block h-full',
                                progress.completed ? 'bg-success' : 'bg-brand',
                            )}
                            style={{
                                width: `${progress.completed ? 100 : progress.percent}%`,
                            }}
                        />
                    </span>
                ) : null}
            </div>
            <div className="flex flex-1 flex-col gap-1.5 p-3">
                <span className="text-label-sm text-link">
                    {t(`workspace.tutorials.categories.${tutorial.category}`)}
                </span>
                <h3 className="line-clamp-2 text-label-lg text-primary">
                    {tutorial.title}
                </h3>
                <span
                    className={cn(
                        'mt-auto flex items-center gap-1 text-caption',
                        progress.completed
                            ? 'text-success-text'
                            : 'text-secondary',
                    )}
                >
                    {progress.completed ? (
                        <>
                            <CheckCircle2 className="size-3.5" aria-hidden />
                            {t('workspace.tutorials.card.completed')}
                        </>
                    ) : inProgress ? (
                        <>
                            <Play className="size-3.5 text-brand" aria-hidden />
                            {t('workspace.tutorials.card.watched', {
                                percent: progress.percent,
                                left: formatVideoLength(
                                    tutorial.duration_sec -
                                        progress.position_sec,
                                ),
                            })}
                        </>
                    ) : (
                        <>
                            <Clock className="size-3.5" aria-hidden />
                            {t('workspace.tutorials.card.not_started')}
                        </>
                    )}
                </span>
            </div>
        </Link>
    );
}
