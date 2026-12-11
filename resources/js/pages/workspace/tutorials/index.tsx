import { Head, Link, router } from '@inertiajs/react';
import { BookOpen, MessageSquare, Play, SearchX } from 'lucide-react';
import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader, SectionHeader } from '@/components/ui/page-header';
import { Progress } from '@/components/ui/progress';
import { SearchInput } from '@/components/ui/search-input';
import type { Tutorial } from '@/components/workspace/tutorials/types';
import {
    formatVideoLength,
    VideoCard,
} from '@/components/workspace/tutorials/video-card';
import { t as translate, useT } from '@/i18n';
import { formatNumber, formatPercent } from '@/lib/format';
import { cn } from '@/lib/utils';
import { index as tutorialsIndex, show } from '@/routes/workspace/tutorials';

type Props = {
    tutorials: Tutorial[];
    all: Tutorial[];
    categories: { key: string; count: number }[];
    filters: { category: string | null; q: string | null };
};

/** Video tutorials library — Figma 16 / Library 33:4147 (empty search 36:46184, mobile 36:46296). */
export default function TutorialsIndex({
    tutorials,
    all,
    categories,
    filters,
}: Props) {
    const t = useT();
    const [query, setQuery] = React.useState(filters.q ?? '');
    const first = React.useRef(true);

    React.useEffect(() => {
        if (first.current) {
            first.current = false;

            return;
        }

        const id = window.setTimeout(
            () =>
                visit({
                    q: query.trim() || undefined,
                    category: filters.category ?? undefined,
                }),
            300,
        );

        return () => window.clearTimeout(id);
    }, [query]);

    function visit(query: { q?: string; category?: string }) {
        router.get(
            tutorialsIndex.url({ query }),
            {},
            { preserveState: true, preserveScroll: true, replace: true },
        );
    }

    const done = all.filter((x) => x.progress.completed).length;
    const total = all.length;
    const percent = total ? Math.round((done / total) * 100) : 0;
    const next = all.find((x) => !x.progress.completed);
    const continuing = all
        .filter((x) => !x.progress.completed && x.progress.position_sec > 0)
        .slice(0, 4);
    const recommended = all
        .filter((x) => !x.progress.completed && x.progress.position_sec === 0)
        .slice(0, 4);
    const filtering = Boolean(filters.q || filters.category);

    return (
        <>
            <Head title={t('workspace.tutorials.title')} />
            <PageHeader
                title={t('workspace.tutorials.title')}
                description={t('workspace.tutorials.description')}
                actions={
                    <SearchInput
                        containerClassName="sm:w-[320px]"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        onClear={() => setQuery('')}
                        placeholder={t(
                            'workspace.tutorials.search_placeholder',
                        )}
                        aria-label={t('workspace.tutorials.search_placeholder')}
                    />
                }
            />

            {total > 0 ? (
                <section className="flex flex-col gap-5 rounded-lg border border-default bg-surface p-5 lg:flex-row lg:items-center lg:gap-8 lg:p-6">
                    <span className="hidden size-12 shrink-0 items-center justify-center rounded-lg bg-brand-subtle text-brand-text sm:flex">
                        <BookOpen className="size-6" aria-hidden />
                    </span>
                    <div className="flex min-w-0 flex-1 flex-col gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-h4 text-primary">
                                {t('workspace.tutorials.course.title')}
                            </h2>
                            <Badge tone="success" size="sm" dot>
                                {t('workspace.tutorials.course.linked')}
                            </Badge>
                        </div>
                        <p className="text-body-sm text-secondary">
                            {t('workspace.tutorials.course.progress_text', {
                                done,
                                total,
                            })}{' '}
                            {done < total
                                ? t('workspace.tutorials.course.remaining', {
                                      count: total - done,
                                  })
                                : t('workspace.tutorials.course.complete')}
                        </p>
                        <div className="flex items-center justify-between text-label-sm text-secondary">
                            <span>
                                {t('workspace.tutorials.course.progress_label')}
                            </span>
                            <span className="tabular">
                                {formatPercent(percent)}
                            </span>
                        </div>
                        <Progress
                            value={percent}
                            size="sm"
                            aria-label={t(
                                'workspace.tutorials.course.progress_label',
                            )}
                        />
                    </div>
                    {next ? (
                        <div className="flex flex-col gap-3 rounded-lg bg-subtle p-4 lg:w-[320px] lg:shrink-0">
                            <span className="text-caption text-secondary">
                                {t('workspace.tutorials.course.next_step')}
                            </span>
                            <p className="text-label-lg text-primary">
                                {next.title}
                            </p>
                            <Button
                                asChild
                                size="sm"
                                leadingIcon={<Play />}
                                className="self-start"
                            >
                                <Link href={show.url(next.slug)}>
                                    {t('workspace.tutorials.course.watch', {
                                        duration: formatVideoLength(
                                            next.duration_sec,
                                        ),
                                    })}
                                </Link>
                            </Button>
                        </div>
                    ) : null}
                </section>
            ) : null}

            {!filtering && continuing.length ? (
                <section className="flex flex-col gap-4">
                    <SectionHeader
                        title={t('workspace.tutorials.continue.title')}
                        description={t('workspace.tutorials.continue.desc')}
                    />
                    <Grid items={continuing} />
                </section>
            ) : null}

            {categories.length ? (
                <nav
                    aria-label={t('workspace.tutorials.title')}
                    className="-mx-1 scrollbar-none flex gap-1 overflow-x-auto px-1"
                >
                    <CategoryChip
                        active={!filters.category}
                        label={t('workspace.tutorials.categories.all')}
                        count={total}
                        onClick={() => visit({ q: filters.q ?? undefined })}
                    />
                    {categories.map((c) => (
                        <CategoryChip
                            key={c.key}
                            active={filters.category === c.key}
                            label={t(`workspace.tutorials.categories.${c.key}`)}
                            count={c.count}
                            onClick={() =>
                                visit({
                                    q: filters.q ?? undefined,
                                    category: c.key,
                                })
                            }
                        />
                    ))}
                </nav>
            ) : null}

            {total === 0 ? (
                <EmptyState
                    icon={<BookOpen />}
                    title={t('workspace.tutorials.empty.none_title')}
                    description={t('workspace.tutorials.empty.none_desc')}
                />
            ) : filtering ? (
                tutorials.length ? (
                    <section className="flex flex-col gap-4">
                        <SectionHeader
                            title={
                                filters.q
                                    ? t('workspace.tutorials.results.title', {
                                          q: filters.q,
                                      })
                                    : t(
                                          `workspace.tutorials.categories.${filters.category}`,
                                      )
                            }
                            description={t('workspace.tutorials.results.desc', {
                                count: tutorials.length,
                            })}
                        />
                        <Grid items={tutorials} />
                    </section>
                ) : (
                    <EmptyState
                        icon={<SearchX />}
                        title={t('workspace.tutorials.empty.title', {
                            q: filters.q ?? '',
                        })}
                        description={t('workspace.tutorials.empty.desc')}
                        actions={
                            <Button
                                variant="secondary"
                                onClick={() => setQuery('')}
                            >
                                {t('workspace.tutorials.empty.clear')}
                            </Button>
                        }
                    />
                )
            ) : (
                <>
                    {recommended.length ? (
                        <section className="flex flex-col gap-4">
                            <SectionHeader
                                title={t(
                                    'workspace.tutorials.recommended.title',
                                )}
                                description={t(
                                    'workspace.tutorials.recommended.desc',
                                )}
                            />
                            <Grid items={recommended} />
                        </section>
                    ) : null}
                    <section className="flex flex-col gap-4">
                        <SectionHeader
                            title={t('workspace.tutorials.all_videos.title')}
                            description={t(
                                'workspace.tutorials.all_videos.desc',
                                { count: total },
                            )}
                        />
                        <Grid items={tutorials} />
                    </section>
                </>
            )}

            <section className="flex items-center gap-4 rounded-lg border border-default bg-subtle p-5">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface text-brand-text">
                    <MessageSquare className="size-5" aria-hidden />
                </span>
                <div className="flex min-w-0 flex-col gap-0.5">
                    <h2 className="text-title text-primary">
                        {t('workspace.tutorials.stuck.title')}
                    </h2>
                    <p className="text-body-sm text-secondary">
                        {t('workspace.tutorials.stuck.desc')}
                    </p>
                </div>
            </section>
        </>
    );
}

function Grid({ items }: { items: Tutorial[] }) {
    return (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {items.map((item) => (
                <VideoCard key={item.id} tutorial={item} />
            ))}
        </div>
    );
}

function CategoryChip({
    active,
    label,
    count,
    onClick,
}: {
    active: boolean;
    label: string;
    count: number;
    onClick: () => void;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            aria-pressed={active}
            className={cn(
                'flex h-9 shrink-0 items-center gap-2 rounded-full px-3 text-label whitespace-nowrap transition-colors outline-none focus-visible:shadow-focus',
                active
                    ? 'bg-brand-subtle text-brand-text'
                    : 'text-secondary hover:bg-hover hover:text-primary',
            )}
        >
            {label}
            <span
                className={cn(
                    'inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-label-sm tabular',
                    active
                        ? 'bg-brand text-on-brand'
                        : 'bg-subtle text-secondary',
                )}
            >
                {formatNumber(count)}
            </span>
        </button>
    );
}

TutorialsIndex.layout = () => ({
    breadcrumbs: [{ label: translate('workspace.tutorials.title') }],
});
