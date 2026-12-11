import { Head, router, useForm } from '@inertiajs/react';
import {
    BookOpen,
    FileText,
    Layers,
    MessageCircleQuestion,
    MoreHorizontal,
    Pencil,
    Plus,
    RefreshCw,
    Search,
    ShieldCheck,
    Trash2,
    Upload,
} from 'lucide-react';
import * as React from 'react';
import type {
    KnowledgeDocument,
    KnowledgeHit,
    KnowledgeItem,
} from '@/components/ai/types';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import type { BadgeTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
    Dialog,
    DialogBody,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { FileDropzone } from '@/components/ui/file-dropzone';
import { IconButton } from '@/components/ui/icon-button';
import { Input } from '@/components/ui/input';
import { KpiCard } from '@/components/ui/kpi-card';
import { PageHeader } from '@/components/ui/page-header';
import { SearchInput } from '@/components/ui/search-input';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import {
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { TagInput } from '@/components/ui/tag-input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { jsonFetch } from '@/components/workspace/lib/json-fetch';
import { t as translate, useT } from '@/i18n';
import { formatNumber, formatRelative } from '@/lib/format';
import { knowledge } from '@/routes/ai';
import {
    reembed as reembedAll,
    search as searchRoute,
} from '@/routes/ai/knowledge';
import {
    destroy as destroyDoc,
    reembed as reembedDoc,
    store as storeDoc,
} from '@/routes/ai/knowledge/documents';
import {
    destroy as destroyItem,
    store as storeItem,
    update as updateItem,
} from '@/routes/ai/knowledge/items';

type Tab = 'faq' | 'documents';
type Props = {
    items: KnowledgeItem[];
    documents: KnowledgeDocument[];
    counts: { items: number; documents: number; chunks: number };
    filters: { q: string };
    tab: Tab;
    maxUploadKb: number;
    canManage: boolean;
};

const EMBED_TONE: Record<string, BadgeTone> = {
    pending: 'info',
    ready: 'success',
    failed: 'danger',
};
const DOC_TONE: Record<string, BadgeTone> = {
    uploaded: 'neutral',
    processing: 'info',
    ready: 'success',
    failed: 'danger',
};

/** Knowledge base — Figma 07 Knowledge Base: Sources 33:18841, Add source 33:26160, Empty 33:32781, FAQ editor 33:67330. */
export default function Knowledge({
    items,
    documents,
    counts,
    filters,
    tab: initialTab,
    maxUploadKb,
    canManage,
}: Props) {
    const t = useT();
    const [tab, setTab] = React.useState<Tab>(initialTab);
    const [editing, setEditing] = React.useState<KnowledgeItem | 'new' | null>(
        null,
    );
    const [uploadOpen, setUploadOpen] = React.useState(false);
    const [q, setQ] = React.useState(filters.q);
    const busy =
        documents.some(
            (d) => d.status === 'uploaded' || d.status === 'processing',
        ) || items.some((i) => i.embedding_status === 'pending');

    // Poll while documents/items are processing.
    React.useEffect(() => {
        if (!busy) {
            return;
        }
        const id = window.setInterval(
            () => router.reload({ only: ['items', 'documents', 'counts'] }),
            4000,
        );

        return () => window.clearInterval(id);
    }, [busy]);

    function search(value: string) {
        setQ(value);
        router.get(
            knowledge.url(),
            { q: value || undefined, tab },
            {
                preserveState: true,
                preserveScroll: true,
                replace: true,
                only: ['items', 'filters'],
            },
        );
    }

    function remove(url: string) {
        if (window.confirm(t('ai.knowledge.confirm_delete'))) {
            router.delete(url, { preserveScroll: true });
        }
    }

    return (
        <div className="flex flex-col gap-6">
            <Head title={t('ai.knowledge.title')} />
            <PageHeader
                title={t('ai.knowledge.title')}
                description={t('ai.knowledge.description')}
                actions={
                    canManage ? (
                        <>
                            <Button
                                variant="secondary"
                                onClick={() =>
                                    router.post(
                                        reembedAll.url(),
                                        {},
                                        { preserveScroll: true },
                                    )
                                }
                            >
                                <RefreshCw /> {t('ai.knowledge.reembed_all')}
                            </Button>
                            <Button
                                variant="secondary"
                                onClick={() => setUploadOpen(true)}
                            >
                                <Upload /> {t('ai.knowledge.upload')}
                            </Button>
                            <Button onClick={() => setEditing('new')}>
                                <Plus /> {t('ai.knowledge.add_faq')}
                            </Button>
                        </>
                    ) : null
                }
            />
            {!canManage ? (
                <Alert type="info" title={t('ai.read_only')} />
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <KpiCard
                    label={t('ai.knowledge.kpi.sources')}
                    value={formatNumber(counts.items + counts.documents)}
                    icon={<BookOpen />}
                />
                <KpiCard
                    label={t('ai.knowledge.kpi.chunks')}
                    value={formatNumber(counts.chunks)}
                    icon={<Layers />}
                />
                <KpiCard
                    label={t('ai.knowledge.kpi.faq')}
                    value={formatNumber(counts.items)}
                    icon={<MessageCircleQuestion />}
                    iconTone="ai"
                />
                <KpiCard
                    label={t('ai.knowledge.kpi.documents')}
                    value={formatNumber(counts.documents)}
                    icon={<FileText />}
                    iconTone="info"
                />
            </div>

            <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
                <div className="flex min-w-0 flex-col gap-4">
                    <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
                        <TabsList>
                            <TabsTrigger
                                value="faq"
                                count={formatNumber(counts.items)}
                            >
                                {t('ai.knowledge.tabs.faq')}
                            </TabsTrigger>
                            <TabsTrigger
                                value="documents"
                                count={formatNumber(counts.documents)}
                            >
                                {t('ai.knowledge.tabs.documents')}
                            </TabsTrigger>
                        </TabsList>
                    </Tabs>

                    {tab === 'faq' ? (
                        <>
                            <SearchInput
                                value={q}
                                onChange={(e) => search(e.target.value)}
                                placeholder={t(
                                    'ai.knowledge.search_placeholder',
                                )}
                                className="max-w-sm"
                            />
                            {items.length === 0 ? (
                                <EmptyState
                                    icon={<MessageCircleQuestion />}
                                    tone="ai"
                                    title={
                                        q
                                            ? t('ai.knowledge.empty_search')
                                            : t('ai.knowledge.empty_faq.title')
                                    }
                                    description={
                                        q
                                            ? undefined
                                            : t('ai.knowledge.empty_faq.desc')
                                    }
                                    actions={
                                        canManage && !q ? (
                                            <Button
                                                onClick={() =>
                                                    setEditing('new')
                                                }
                                            >
                                                <Plus />{' '}
                                                {t('ai.knowledge.add_faq')}
                                            </Button>
                                        ) : undefined
                                    }
                                />
                            ) : (
                                <TableContainer>
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead>
                                                    {t('ai.knowledge.question')}
                                                </TableHead>
                                                <TableHead className="hidden md:table-cell">
                                                    {t('ai.knowledge.status')}
                                                </TableHead>
                                                <TableHead className="hidden md:table-cell">
                                                    {t('ai.knowledge.updated')}
                                                </TableHead>
                                                <TableHead align="end">
                                                    <span className="sr-only">
                                                        {t(
                                                            'ai.knowledge.actions',
                                                        )}
                                                    </span>
                                                </TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {items.map((item) => (
                                                <TableRow
                                                    key={item.id}
                                                    className={
                                                        item.is_active
                                                            ? undefined
                                                            : 'opacity-60'
                                                    }
                                                >
                                                    <TableCell className="w-full max-w-0">
                                                        <p className="truncate text-label-lg text-primary">
                                                            {item.question}
                                                        </p>
                                                        <p className="line-clamp-2 text-body-sm text-secondary">
                                                            {item.answer}
                                                        </p>
                                                        {item.tags.length >
                                                        0 ? (
                                                            <div className="mt-1 flex flex-wrap gap-1">
                                                                {item.tags.map(
                                                                    (tag) => (
                                                                        <Badge
                                                                            key={
                                                                                tag
                                                                            }
                                                                            size="sm"
                                                                        >
                                                                            {
                                                                                tag
                                                                            }
                                                                        </Badge>
                                                                    ),
                                                                )}
                                                            </div>
                                                        ) : null}
                                                    </TableCell>
                                                    <TableCell className="hidden md:table-cell">
                                                        {item.embedding_status ? (
                                                            <Badge
                                                                tone={
                                                                    EMBED_TONE[
                                                                        item
                                                                            .embedding_status
                                                                    ]
                                                                }
                                                                dot
                                                                size="sm"
                                                            >
                                                                {t(
                                                                    `ai.knowledge.embedding.${item.embedding_status}`,
                                                                )}
                                                            </Badge>
                                                        ) : null}
                                                    </TableCell>
                                                    <TableCell className="hidden whitespace-nowrap text-secondary md:table-cell">
                                                        {item.updated_at
                                                            ? formatRelative(
                                                                  item.updated_at,
                                                              )
                                                            : '—'}
                                                    </TableCell>
                                                    <TableCell align="end">
                                                        {canManage ? (
                                                            <RowMenu
                                                                label={t(
                                                                    'ai.knowledge.actions',
                                                                )}
                                                            >
                                                                <DropdownMenuItem
                                                                    onSelect={() =>
                                                                        setEditing(
                                                                            item,
                                                                        )
                                                                    }
                                                                >
                                                                    <Pencil />{' '}
                                                                    {t(
                                                                        'ai.knowledge.edit',
                                                                    )}
                                                                </DropdownMenuItem>
                                                                <DropdownMenuItem
                                                                    onSelect={() =>
                                                                        remove(
                                                                            destroyItem.url(
                                                                                item.id,
                                                                            ),
                                                                        )
                                                                    }
                                                                >
                                                                    <Trash2 />{' '}
                                                                    {t(
                                                                        'ai.knowledge.delete',
                                                                    )}
                                                                </DropdownMenuItem>
                                                            </RowMenu>
                                                        ) : null}
                                                    </TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </TableContainer>
                            )}
                        </>
                    ) : documents.length === 0 ? (
                        <EmptyState
                            icon={<FileText />}
                            title={t('ai.knowledge.empty_docs.title')}
                            description={t('ai.knowledge.empty_docs.desc')}
                            actions={
                                canManage ? (
                                    <Button onClick={() => setUploadOpen(true)}>
                                        <Upload /> {t('ai.knowledge.upload')}
                                    </Button>
                                ) : undefined
                            }
                        />
                    ) : (
                        <TableContainer>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>
                                            {t('ai.knowledge.file')}
                                        </TableHead>
                                        <TableHead
                                            align="end"
                                            className="hidden sm:table-cell"
                                        >
                                            {t('ai.knowledge.chunks')}
                                        </TableHead>
                                        <TableHead>
                                            {t('ai.knowledge.status')}
                                        </TableHead>
                                        <TableHead className="hidden md:table-cell">
                                            {t('ai.knowledge.updated')}
                                        </TableHead>
                                        <TableHead align="end">
                                            <span className="sr-only">
                                                {t('ai.knowledge.actions')}
                                            </span>
                                        </TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {documents.map((d) => (
                                        <TableRow key={d.id}>
                                            <TableCell>
                                                <div className="flex items-center gap-3">
                                                    <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-subtle text-secondary">
                                                        <FileText
                                                            className="size-4"
                                                            aria-hidden
                                                        />
                                                    </span>
                                                    <div className="min-w-0">
                                                        <p className="truncate text-label-lg text-primary">
                                                            {d.title}
                                                        </p>
                                                        <p className="truncate text-caption text-tertiary">
                                                            {d.file_name}
                                                            {d.page_count
                                                                ? ` · ${t('ai.knowledge.pages', { count: d.page_count })}`
                                                                : ''}{' '}
                                                            ·{' '}
                                                            {formatNumber(
                                                                Math.max(
                                                                    1,
                                                                    Math.round(
                                                                        d.size_bytes /
                                                                            1024,
                                                                    ),
                                                                ),
                                                            )}{' '}
                                                            KB
                                                        </p>
                                                    </div>
                                                </div>
                                            </TableCell>
                                            <TableCell
                                                align="end"
                                                className="hidden sm:table-cell"
                                            >
                                                {formatNumber(d.chunk_count)}
                                            </TableCell>
                                            <TableCell>
                                                {d.status ? (
                                                    <Badge
                                                        tone={
                                                            DOC_TONE[d.status]
                                                        }
                                                        dot
                                                        size="sm"
                                                        icon={
                                                            d.status ===
                                                            'processing' ? (
                                                                <Spinner />
                                                            ) : undefined
                                                        }
                                                    >
                                                        {t(
                                                            `ai.knowledge.doc_status.${d.status}`,
                                                        )}
                                                    </Badge>
                                                ) : null}
                                                {d.error ? (
                                                    <p className="mt-1 max-w-64 text-caption text-danger-text">
                                                        {d.error}
                                                    </p>
                                                ) : null}
                                            </TableCell>
                                            <TableCell className="hidden whitespace-nowrap text-secondary md:table-cell">
                                                {d.updated_at
                                                    ? formatRelative(
                                                          d.updated_at,
                                                      )
                                                    : '—'}
                                            </TableCell>
                                            <TableCell align="end">
                                                {canManage ? (
                                                    <RowMenu
                                                        label={t(
                                                            'ai.knowledge.actions',
                                                        )}
                                                    >
                                                        <DropdownMenuItem
                                                            onSelect={() =>
                                                                router.post(
                                                                    reembedDoc.url(
                                                                        d.id,
                                                                    ),
                                                                    {},
                                                                    {
                                                                        preserveScroll: true,
                                                                    },
                                                                )
                                                            }
                                                        >
                                                            <RefreshCw />{' '}
                                                            {t(
                                                                'ai.knowledge.reprocess',
                                                            )}
                                                        </DropdownMenuItem>
                                                        <DropdownMenuItem
                                                            onSelect={() =>
                                                                remove(
                                                                    destroyDoc.url(
                                                                        d.id,
                                                                    ),
                                                                )
                                                            }
                                                        >
                                                            <Trash2 />{' '}
                                                            {t(
                                                                'ai.knowledge.delete',
                                                            )}
                                                        </DropdownMenuItem>
                                                    </RowMenu>
                                                ) : null}
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    )}
                </div>

                <div className="flex flex-col gap-6">
                    <RetrievalTester />
                    <Card className="flex flex-col gap-2 p-5">
                        <div className="flex items-center justify-between gap-2">
                            <h2 className="text-h4 text-primary">
                                {t('ai.knowledge.live_catalog.title')}
                            </h2>
                            <ShieldCheck
                                className="size-5 text-success-text"
                                aria-hidden
                            />
                        </div>
                        <p className="text-body-sm text-secondary">
                            {t('ai.knowledge.live_catalog.desc')}
                        </p>
                    </Card>
                </div>
            </div>

            <ItemDialog item={editing} onClose={() => setEditing(null)} />
            <UploadDialog
                open={uploadOpen}
                onClose={() => setUploadOpen(false)}
                maxUploadKb={maxUploadKb}
            />
        </div>
    );
}

function RowMenu({
    label,
    children,
}: {
    label: string;
    children: React.ReactNode;
}) {
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <IconButton
                    label={label}
                    icon={<MoreHorizontal />}
                    size="sm"
                    tooltip={false}
                />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">{children}</DropdownMenuContent>
        </DropdownMenu>
    );
}

function ItemDialog({
    item,
    onClose,
}: {
    item: KnowledgeItem | 'new' | null;
    onClose: () => void;
}) {
    const t = useT();
    const existing = item && item !== 'new' ? item : null;
    const form = useForm({
        question: '',
        answer: '',
        tags: [] as string[],
        is_active: true,
    });

    React.useEffect(() => {
        if (item) {
            form.setData({
                question: existing?.question ?? '',
                answer: existing?.answer ?? '',
                tags: existing?.tags ?? [],
                is_active: existing?.is_active ?? true,
            });
            form.clearErrors();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [item]);

    function submit(e: React.FormEvent) {
        e.preventDefault();
        const opts = { preserveScroll: true, onSuccess: onClose };
        if (existing) {
            form.patch(updateItem.url(existing.id), opts);
        } else {
            form.post(storeItem.url(), opts);
        }
    }

    return (
        <Dialog open={item !== null} onOpenChange={(o) => !o && onClose()}>
            <DialogContent size="lg">
                <form
                    onSubmit={submit}
                    noValidate
                    className="flex min-h-0 flex-col"
                >
                    <DialogHeader>
                        <DialogTitle>
                            {existing
                                ? t('ai.knowledge.edit_faq')
                                : t('ai.knowledge.new_faq')}
                        </DialogTitle>
                        <DialogDescription>
                            {t('ai.knowledge.faq_hint')}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogBody className="flex flex-col gap-4">
                        <Field
                            label={t('ai.knowledge.question')}
                            error={form.errors.question}
                            required
                        >
                            <Input
                                value={form.data.question}
                                onChange={(e) =>
                                    form.setData('question', e.target.value)
                                }
                                maxLength={500}
                                invalid={!!form.errors.question}
                                autoFocus
                            />
                        </Field>
                        <Field
                            label={t('ai.knowledge.answer')}
                            error={form.errors.answer}
                            required
                        >
                            <Textarea
                                value={form.data.answer}
                                onChange={(e) =>
                                    form.setData('answer', e.target.value)
                                }
                                maxLength={4000}
                                showCount
                                rows={5}
                                invalid={!!form.errors.answer}
                            />
                        </Field>
                        <Field label={t('ai.knowledge.tags')}>
                            <TagInput
                                value={form.data.tags}
                                onChange={(v) => form.setData('tags', v)}
                                placeholder={t('ai.knowledge.tags_placeholder')}
                                max={10}
                            />
                        </Field>
                        <Switch
                            checked={form.data.is_active}
                            onCheckedChange={(v) =>
                                form.setData('is_active', v)
                            }
                            label={t('ai.knowledge.active')}
                        />
                    </DialogBody>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={onClose}
                        >
                            {t('ai.knowledge.cancel')}
                        </Button>
                        <Button type="submit" loading={form.processing}>
                            {t('ai.knowledge.save')}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function UploadDialog({
    open,
    onClose,
    maxUploadKb,
}: {
    open: boolean;
    onClose: () => void;
    maxUploadKb: number;
}) {
    const t = useT();
    const form = useForm<{ file: File | null; title: string }>({
        file: null,
        title: '',
    });
    const maxMb = Math.round(maxUploadKb / 1024);
    const tooLarge =
        form.data.file !== null && form.data.file.size > maxUploadKb * 1024;

    function submit(e: React.FormEvent) {
        e.preventDefault();
        form.post(storeDoc.url(), {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                form.reset();
                onClose();
            },
        });
    }

    return (
        <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
            <DialogContent>
                <form
                    onSubmit={submit}
                    noValidate
                    className="flex min-h-0 flex-col"
                >
                    <DialogHeader>
                        <DialogTitle>
                            {t('ai.knowledge.upload_title')}
                        </DialogTitle>
                    </DialogHeader>
                    <DialogBody className="flex flex-col gap-4">
                        <FileDropzone
                            accept=".pdf,.txt,.md,.csv,application/pdf,text/plain,text/markdown,text/csv"
                            onFiles={(files) =>
                                form.setData('file', files[0] ?? null)
                            }
                            title={
                                form.data.file
                                    ? form.data.file.name
                                    : t('ai.knowledge.upload_drop')
                            }
                            hint={t('ai.knowledge.upload_hint', {
                                size: maxMb,
                            })}
                        />
                        {tooLarge ? (
                            <Alert
                                type="error"
                                title={t('ai.knowledge.too_large', {
                                    size: maxMb,
                                })}
                            />
                        ) : null}
                        {form.errors.file ? (
                            <Alert type="error" title={form.errors.file} />
                        ) : null}
                        <Field
                            label={t('ai.knowledge.doc_title')}
                            error={form.errors.title}
                        >
                            <Input
                                value={form.data.title}
                                onChange={(e) =>
                                    form.setData('title', e.target.value)
                                }
                                maxLength={200}
                            />
                        </Field>
                    </DialogBody>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={onClose}
                        >
                            {t('ai.knowledge.cancel')}
                        </Button>
                        <Button
                            type="submit"
                            loading={form.processing}
                            disabled={!form.data.file || tooLarge}
                        >
                            <Upload /> {t('ai.knowledge.upload')}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function RetrievalTester() {
    const t = useT();
    const [query, setQuery] = React.useState('');
    const [state, setState] = React.useState<{
        loading: boolean;
        error: boolean;
        results: KnowledgeHit[] | null;
        semantic: boolean;
    }>({ loading: false, error: false, results: null, semantic: true });

    async function run(e: React.FormEvent) {
        e.preventDefault();
        if (!query.trim()) {
            return;
        }
        setState((s) => ({ ...s, loading: true, error: false }));
        try {
            const res = await jsonFetch<{
                data: { results: KnowledgeHit[]; semantic: boolean };
            }>(searchRoute.url({ query: { query, limit: 5 } }));
            setState({
                loading: false,
                error: false,
                results: res.data.results,
                semantic: res.data.semantic,
            });
        } catch {
            setState((s) => ({ ...s, loading: false, error: true }));
        }
    }

    return (
        <Card className="flex flex-col gap-4 p-5">
            <div>
                <h2 className="text-h4 text-primary">
                    {t('ai.knowledge.tester.title')}
                </h2>
                <p className="text-body-sm text-secondary">
                    {t('ai.knowledge.tester.desc')}
                </p>
            </div>
            <form onSubmit={run} className="flex gap-2">
                <Input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t('ai.knowledge.tester.placeholder')}
                    aria-label={t('ai.knowledge.tester.title')}
                    maxLength={500}
                />
                <IconButton
                    type="submit"
                    variant="primary"
                    label={t('ai.knowledge.tester.run')}
                    icon={<Search />}
                    loading={state.loading}
                />
            </form>
            {state.error ? (
                <Alert type="error" title={translate('ai.errors.generic')} />
            ) : null}
            {state.results !== null && !state.semantic ? (
                <p className="text-caption text-tertiary">
                    {t('ai.knowledge.tester.lexical')}
                </p>
            ) : null}
            {state.results !== null && state.results.length === 0 ? (
                <p className="text-body-sm text-secondary">
                    {t('ai.knowledge.tester.empty')}
                </p>
            ) : null}
            {state.results?.map((r) => (
                <div
                    key={`${r.kind}:${r.id}`}
                    className="flex flex-col gap-1 rounded-lg border border-default p-3"
                >
                    <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-label text-primary">
                            {r.source_title}
                        </span>
                        <Badge size="sm" tone="ai">
                            {t(`ai.knowledge.tester.kinds.${r.kind}`)}
                        </Badge>
                    </div>
                    <p className="line-clamp-3 text-body-sm text-secondary">
                        {r.content}
                    </p>
                    <span className="text-caption text-tertiary tabular">
                        {t('ai.knowledge.tester.score')}: {r.score.toFixed(3)}
                    </span>
                </div>
            ))}
        </Card>
    );
}

Knowledge.layout = () => ({
    breadcrumbs: [
        { label: translate('ai.knowledge.title'), href: knowledge.url() },
    ],
});
