import { Head, Link, router } from '@inertiajs/react';
import {
    CheckCircle2,
    Clock,
    Languages,
    PlayCircle,
    RotateCcw,
    ThumbsDown,
    ThumbsUp,
    Video,
} from 'lucide-react';
import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import type { Tutorial } from '@/components/workspace/tutorials/types';
import {
    formatVideoLength,
    VideoCard,
} from '@/components/workspace/tutorials/video-card';
import { t as translate, useT } from '@/i18n';
import { formatPercent } from '@/lib/format';
import {
    index as tutorialsIndex,
    progress as progressRoute,
} from '@/routes/workspace/tutorials';

type Props = { tutorial: Tutorial; next: Tutorial[] };

function xsrf(): string {
    const match = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]+)/);

    return match ? decodeURIComponent(match[1]) : '';
}

/** Post progress without an Inertia visit (the player keeps playing). */
async function saveProgress(
    id: string,
    positionSec: number,
    completed?: boolean,
): Promise<void> {
    await fetch(progressRoute.url(id), {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'X-XSRF-TOKEN': xsrf(),
        },
        body: JSON.stringify({
            position_sec: Math.floor(positionSec),
            ...(completed === undefined ? {} : { completed }),
        }),
    }).catch(() => undefined);
}

/** Video player — Figma 16 / Player 36:10664 (failed-to-load 36:11375 covers the placeholder state). */
export default function TutorialShow({ tutorial, next }: Props) {
    const t = useT();
    const frame = React.useRef<HTMLIFrameElement>(null);
    const [position, setPosition] = React.useState(
        tutorial.progress.position_sec,
    );
    const [helpful, setHelpful] = React.useState<boolean | null>(null);
    const lastSaved = React.useRef(tutorial.progress.position_sec);
    const isPlaceholder = /placeholder-/.test(tutorial.video_url);
    const percent = tutorial.progress.completed
        ? 100
        : Math.min(
              100,
              Math.round((position / Math.max(1, tutorial.duration_sec)) * 100),
          );

    // YouTube IFrame API over postMessage (enablejsapi=1): currentTime + ended state, saved every 15 s.
    React.useEffect(() => {
        if (tutorial.video_provider !== 'youtube' || isPlaceholder) {
            return;
        }

        const onMessage = (e: MessageEvent) => {
            if (!/youtube(-nocookie)?\.com$/.test(new URL(e.origin).hostname)) {
                return;
            }

            let data: {
                event?: string;
                info?: { currentTime?: number; playerState?: number };
            };
            try {
                data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
            } catch {
                return;
            }

            const info = data.info ?? {};
            if (typeof info.currentTime === 'number') {
                setPosition((p) => Math.max(p, info.currentTime!));
                if (info.currentTime - lastSaved.current >= 15) {
                    lastSaved.current = info.currentTime;
                    void saveProgress(tutorial.id, info.currentTime);
                }
            }
            if (info.playerState === 0) {
                void saveProgress(tutorial.id, tutorial.duration_sec, true);
            }
        };
        const listen = () =>
            frame.current?.contentWindow?.postMessage(
                JSON.stringify({ event: 'listening', id: tutorial.id }),
                '*',
            );

        window.addEventListener('message', onMessage);
        frame.current?.addEventListener('load', listen);

        return () => {
            window.removeEventListener('message', onMessage);
        };
    }, [
        tutorial.id,
        tutorial.duration_sec,
        tutorial.video_provider,
        isPlaceholder,
    ]);

    function mark(completed: boolean) {
        router.post(
            progressRoute.url(tutorial.id),
            { position_sec: completed ? tutorial.duration_sec : 0, completed },
            { preserveScroll: true, only: ['tutorial', 'next'] },
        );
    }

    const src = `${tutorial.embed_url}${tutorial.embed_url.includes('?') ? '&' : '?'}enablejsapi=1&start=${tutorial.progress.completed ? 0 : Math.floor(tutorial.progress.position_sec)}&origin=${encodeURIComponent(typeof window === 'undefined' ? '' : window.location.origin)}`;

    return (
        <>
            <Head title={tutorial.title} />
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
                <div className="flex min-w-0 flex-col gap-5">
                    <div className="dark relative aspect-video overflow-hidden rounded-lg bg-canvas">
                        {isPlaceholder ? (
                            <div className="flex size-full flex-col items-center justify-center gap-3 p-6 text-center">
                                <Video
                                    className="size-10 text-secondary"
                                    aria-hidden
                                />
                                <p className="text-body text-primary">
                                    {t(
                                        'workspace.tutorials.player.placeholder',
                                    )}
                                </p>
                                <span className="font-mono-id text-label-sm text-secondary">
                                    {formatVideoLength(tutorial.duration_sec)}
                                </span>
                            </div>
                        ) : (
                            <iframe
                                ref={frame}
                                title={tutorial.title}
                                src={src}
                                className="absolute inset-0 size-full"
                                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                allowFullScreen
                            />
                        )}
                    </div>

                    <div className="flex flex-col gap-3">
                        <h1 className="text-h2 text-primary">
                            {tutorial.title}
                        </h1>
                        <div className="flex flex-wrap items-center gap-3 text-caption text-secondary">
                            <Badge tone="brand" size="sm">
                                {t(
                                    `workspace.tutorials.categories.${tutorial.category}`,
                                )}
                            </Badge>
                            <span className="inline-flex items-center gap-1">
                                <Clock className="size-3.5" aria-hidden />
                                {t('workspace.tutorials.player.minutes', {
                                    duration: formatVideoLength(
                                        tutorial.duration_sec,
                                    ),
                                })}
                            </span>
                            <span className="inline-flex items-center gap-1">
                                <Languages className="size-3.5" aria-hidden />
                                {t('workspace.tutorials.player.language')}
                            </span>
                            {tutorial.is_new ? (
                                <Badge tone="ai" size="sm">
                                    {t('workspace.tutorials.card.new')}
                                </Badge>
                            ) : null}
                        </div>
                        <p className="text-body text-secondary">
                            {tutorial.description}
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-default bg-surface px-4 py-3">
                        <span className="text-label text-primary">
                            {t('workspace.tutorials.player.helpful')}
                        </span>
                        {helpful === null ? (
                            <>
                                <Button
                                    variant="secondary"
                                    size="sm"
                                    leadingIcon={<ThumbsUp />}
                                    onClick={() => setHelpful(true)}
                                >
                                    {t('workspace.tutorials.player.yes')}
                                </Button>
                                <Button
                                    variant="secondary"
                                    size="sm"
                                    leadingIcon={<ThumbsDown />}
                                    onClick={() => setHelpful(false)}
                                >
                                    {t('workspace.tutorials.player.no')}
                                </Button>
                            </>
                        ) : (
                            <span className="text-body-sm text-secondary">
                                {t('workspace.tutorials.player.thanks')}
                            </span>
                        )}
                    </div>

                    {next.length ? (
                        <section className="flex flex-col gap-4">
                            <h2 className="text-h4 text-primary">
                                {t('workspace.tutorials.player.next')}
                            </h2>
                            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                                {next.map((item) => (
                                    <VideoCard key={item.id} tutorial={item} />
                                ))}
                            </div>
                        </section>
                    ) : null}
                </div>

                <aside className="flex flex-col gap-4">
                    <section className="flex flex-col gap-3 rounded-lg border border-default bg-surface p-5">
                        <h2 className="text-title text-primary">
                            {t('workspace.tutorials.player.progress')}
                        </h2>
                        <div className="flex items-center justify-between text-label-sm text-secondary">
                            <span>
                                {formatVideoLength(
                                    tutorial.progress.completed
                                        ? tutorial.duration_sec
                                        : position,
                                )}{' '}
                                / {formatVideoLength(tutorial.duration_sec)}
                            </span>
                            <span className="tabular">
                                {formatPercent(percent)}
                            </span>
                        </div>
                        <Progress
                            value={percent}
                            size="sm"
                            tone={
                                tutorial.progress.completed
                                    ? 'success'
                                    : 'brand'
                            }
                            aria-label={t(
                                'workspace.tutorials.player.progress',
                            )}
                        />
                        {tutorial.progress.completed ? (
                            <>
                                <p className="flex items-center gap-1.5 text-label text-success-text">
                                    <CheckCircle2
                                        className="size-4"
                                        aria-hidden
                                    />
                                    {t('workspace.tutorials.player.watched')}
                                </p>
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    leadingIcon={<RotateCcw />}
                                    onClick={() => mark(false)}
                                    className="self-start"
                                >
                                    {t(
                                        'workspace.tutorials.player.mark_unwatched',
                                    )}
                                </Button>
                            </>
                        ) : (
                            <Button
                                size="sm"
                                leadingIcon={<CheckCircle2 />}
                                onClick={() => mark(true)}
                                className="self-start"
                            >
                                {t('workspace.tutorials.player.mark_watched')}
                            </Button>
                        )}
                    </section>
                    <section className="flex flex-col gap-3 rounded-lg bg-subtle p-5">
                        <h2 className="text-title text-primary">
                            {t('workspace.tutorials.stuck.title')}
                        </h2>
                        <p className="text-body-sm text-secondary">
                            {t('workspace.tutorials.stuck.desc')}
                        </p>
                        <Button
                            asChild
                            variant="secondary"
                            size="sm"
                            leadingIcon={<PlayCircle />}
                            className="self-start"
                        >
                            <Link href={tutorialsIndex.url()}>
                                {t('workspace.tutorials.player.back')}
                            </Link>
                        </Button>
                    </section>
                </aside>
            </div>
        </>
    );
}

TutorialShow.layout = (props: { tutorial: Tutorial }) => ({
    breadcrumbs: [
        {
            label: translate('workspace.tutorials.title'),
            href: tutorialsIndex.url(),
        },
        {
            label: translate(
                `workspace.tutorials.categories.${props.tutorial.category}`,
            ),
        },
    ],
    content: 'wide' as const,
});
