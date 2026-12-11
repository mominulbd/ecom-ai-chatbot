import { Head, Link, router } from '@inertiajs/react';
import { FileText, Plus, RefreshCw, Trash2 } from 'lucide-react';
import * as React from 'react';
import { TemplatePreview } from '@/components/channels/template-preview';
import type { Channel, WhatsappTemplate } from '@/components/channels/types';
import type { BadgeTone } from '@/components/ui/badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogBody,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { SearchInput } from '@/components/ui/search-input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import {
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { t as translate, useT } from '@/i18n';
import { formatRelative } from '@/lib/format';
import channelRoutes from '@/routes/channels';

type Paginated<T> = {
    data: T[];
    links?: { next: string | null; prev: string | null };
    meta?: { next_cursor: string | null; prev_cursor: string | null };
};

type Props = {
    filters: { channel_id?: string; status?: string; search?: string };
    templates: Paginated<WhatsappTemplate>;
    channels: Channel[];
    can_manage: boolean;
};

const STATUS_TONE: Record<string, BadgeTone> = {
    APPROVED: 'success',
    PENDING: 'info',
    IN_APPEAL: 'info',
    REJECTED: 'danger',
    DISABLED: 'danger',
    PAUSED: 'warning',
    FLAGGED: 'warning',
    LIMIT_EXCEEDED: 'warning',
};
const STATUSES = [
    'APPROVED',
    'PENDING',
    'REJECTED',
    'PAUSED',
    'DISABLED',
    'FLAGGED',
];

/** WhatsApp templates list (legacy channels/whatsapp/templates). */
export default function TemplatesIndex({
    filters,
    templates,
    channels,
    can_manage,
}: Props) {
    const t = useT();
    const [search, setSearch] = React.useState(filters.search ?? '');
    const [preview, setPreview] = React.useState<WhatsappTemplate | null>(null);
    const [deleting, setDeleting] = React.useState<WhatsappTemplate | null>(
        null,
    );
    const [syncing, setSyncing] = React.useState(false);
    const apply = (next: Partial<Props['filters']>) =>
        router.get(
            channelRoutes.templates.index().url,
            { ...filters, ...next },
            { preserveState: true, preserveScroll: true, replace: true },
        );

    React.useEffect(() => {
        if ((filters.search ?? '') === search) return;
        const id = window.setTimeout(
            () => apply({ search: search || undefined }),
            300,
        );
        return () => window.clearTimeout(id);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search]);

    return (
        <>
            <Head title={t('channels.templates.title')} />
            <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-4 py-6 sm:px-8">
                <PageHeader
                    title={t('channels.templates.title')}
                    description={t('channels.templates.subtitle')}
                    actions={
                        can_manage && channels.length > 0 ? (
                            <>
                                <Button
                                    variant="secondary"
                                    loading={syncing}
                                    onClick={() =>
                                        router.post(
                                            channelRoutes.templates.sync().url,
                                            {},
                                            {
                                                preserveScroll: true,
                                                onStart: () => setSyncing(true),
                                                onFinish: () =>
                                                    setSyncing(false),
                                            },
                                        )
                                    }
                                >
                                    <RefreshCw aria-hidden />
                                    {t('channels.templates.sync')}
                                </Button>
                                <Button asChild>
                                    <Link
                                        href={
                                            channelRoutes.templates.create().url
                                        }
                                    >
                                        <Plus aria-hidden />
                                        {t('channels.templates.new')}
                                    </Link>
                                </Button>
                            </>
                        ) : null
                    }
                />

                {channels.length === 0 ? (
                    <EmptyState
                        icon={<FileText />}
                        title={t('channels.templates.no_whatsapp.title')}
                        description={t('channels.templates.no_whatsapp.body')}
                        actions={
                            <Button asChild>
                                <Link href={channelRoutes.index().url}>
                                    {t('channels.add_channel')}
                                </Link>
                            </Button>
                        }
                    />
                ) : (
                    <>
                        <div className="flex flex-wrap gap-3">
                            <SearchInput
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                onClear={() => setSearch('')}
                                placeholder={t('channels.templates.search')}
                                containerClassName="w-full sm:w-72"
                            />
                            <Select
                                value={filters.status ?? 'all'}
                                onValueChange={(v) =>
                                    apply({
                                        status: v === 'all' ? undefined : v,
                                    })
                                }
                            >
                                <SelectTrigger className="w-48">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">
                                        {t('channels.templates.all_statuses')}
                                    </SelectItem>
                                    {STATUSES.map((s) => (
                                        <SelectItem key={s} value={s}>
                                            {t(
                                                `channels.templates.status.${s}`,
                                            )}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        {templates.data.length === 0 ? (
                            <EmptyState
                                icon={<FileText />}
                                tone="brand"
                                title={t('channels.templates.empty.title')}
                                description={t('channels.templates.empty.body')}
                            />
                        ) : (
                            <TableContainer>
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>
                                                {t(
                                                    'channels.templates.columns.name',
                                                )}
                                            </TableHead>
                                            <TableHead>
                                                {t(
                                                    'channels.templates.columns.category',
                                                )}
                                            </TableHead>
                                            <TableHead className="hidden sm:table-cell">
                                                {t(
                                                    'channels.templates.columns.language',
                                                )}
                                            </TableHead>
                                            <TableHead>
                                                {t(
                                                    'channels.templates.columns.status',
                                                )}
                                            </TableHead>
                                            <TableHead className="hidden md:table-cell">
                                                {t(
                                                    'channels.templates.columns.quality',
                                                )}
                                            </TableHead>
                                            <TableHead className="hidden md:table-cell">
                                                {t(
                                                    'channels.templates.columns.updated',
                                                )}
                                            </TableHead>
                                            <TableHead align="end">
                                                <span className="sr-only">
                                                    …
                                                </span>
                                            </TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {templates.data.map((tpl) => (
                                            <TableRow key={tpl.id}>
                                                <TableCell>
                                                    <button
                                                        type="button"
                                                        className="text-start"
                                                        onClick={() =>
                                                            setPreview(tpl)
                                                        }
                                                    >
                                                        <span className="block font-mono-id text-label-lg text-primary">
                                                            {tpl.name}
                                                        </span>
                                                        <span className="line-clamp-1 max-w-[320px] text-body-sm text-secondary">
                                                            {tpl.preview_text}
                                                        </span>
                                                    </button>
                                                </TableCell>
                                                <TableCell>
                                                    {t(
                                                        `channels.templates.category.${tpl.category}`,
                                                    )}
                                                </TableCell>
                                                <TableCell className="hidden sm:table-cell">
                                                    {t(
                                                        `channels.templates.languages.${tpl.language}`,
                                                    )}
                                                </TableCell>
                                                <TableCell>
                                                    <Badge
                                                        tone={
                                                            STATUS_TONE[
                                                                tpl.status
                                                            ] ?? 'neutral'
                                                        }
                                                        size="sm"
                                                        dot
                                                    >
                                                        {t(
                                                            `channels.templates.status.${tpl.status}`,
                                                        )}
                                                    </Badge>
                                                    {tpl.rejected_reason ? (
                                                        <span className="mt-1 block text-caption text-danger-text">
                                                            {t(
                                                                'channels.templates.reason',
                                                                {
                                                                    reason: tpl.rejected_reason,
                                                                },
                                                            )}
                                                        </span>
                                                    ) : null}
                                                </TableCell>
                                                <TableCell className="hidden md:table-cell">
                                                    {t(
                                                        `channels.checks.quality_values.${['GREEN', 'YELLOW', 'RED'].includes(tpl.quality_rating) ? tpl.quality_rating : 'UNKNOWN'}`,
                                                    )}
                                                </TableCell>
                                                <TableCell className="hidden text-body-sm text-secondary md:table-cell">
                                                    {tpl.status_updated_at
                                                        ? formatRelative(
                                                              tpl.status_updated_at,
                                                          )
                                                        : '—'}
                                                </TableCell>
                                                <TableCell align="end">
                                                    {can_manage ? (
                                                        <Button
                                                            variant="danger-ghost"
                                                            size="icon"
                                                            className="size-8"
                                                            aria-label={t(
                                                                'channels.templates.delete.submit',
                                                            )}
                                                            onClick={() =>
                                                                setDeleting(tpl)
                                                            }
                                                        >
                                                            <Trash2
                                                                aria-hidden
                                                            />
                                                        </Button>
                                                    ) : null}
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </TableContainer>
                        )}
                        {templates.links?.next || templates.links?.prev ? (
                            <div className="flex justify-end gap-2">
                                <Button
                                    variant="secondary"
                                    size="sm"
                                    disabled={!templates.links?.prev}
                                    onClick={() =>
                                        templates.links?.prev &&
                                        router.get(
                                            templates.links.prev,
                                            {},
                                            { preserveState: true },
                                        )
                                    }
                                >
                                    {t('core.common.previous')}
                                </Button>
                                <Button
                                    variant="secondary"
                                    size="sm"
                                    disabled={!templates.links?.next}
                                    onClick={() =>
                                        templates.links?.next &&
                                        router.get(
                                            templates.links.next,
                                            {},
                                            { preserveState: true },
                                        )
                                    }
                                >
                                    {t('core.common.next')}
                                </Button>
                            </div>
                        ) : null}
                    </>
                )}
            </div>

            <Dialog
                open={preview !== null}
                onOpenChange={(o) => !o && setPreview(null)}
            >
                <DialogContent size="sm" closeLabel={t('core.common.close')}>
                    {preview ? (
                        <>
                            <DialogHeader>
                                <DialogTitle className="font-mono-id">
                                    {preview.name}
                                </DialogTitle>
                            </DialogHeader>
                            <DialogBody>
                                <TemplatePreview
                                    components={preview.components}
                                />
                            </DialogBody>
                        </>
                    ) : null}
                </DialogContent>
            </Dialog>

            <Dialog
                open={deleting !== null}
                onOpenChange={(o) => !o && setDeleting(null)}
            >
                <DialogContent size="sm" closeLabel={t('core.common.close')}>
                    {deleting ? (
                        <>
                            <DialogHeader>
                                <DialogTitle>
                                    {t('channels.templates.delete.title', {
                                        name: deleting.name,
                                    })}
                                </DialogTitle>
                                <DialogDescription>
                                    {t('channels.templates.delete.body')}
                                </DialogDescription>
                            </DialogHeader>
                            <DialogBody />
                            <DialogFooter>
                                <Button
                                    variant="secondary"
                                    onClick={() => setDeleting(null)}
                                >
                                    {t('core.common.cancel')}
                                </Button>
                                <Button
                                    variant="danger"
                                    onClick={() =>
                                        router.delete(
                                            channelRoutes.templates.destroy(
                                                deleting.id,
                                            ).url,
                                            {
                                                preserveScroll: true,
                                                onFinish: () =>
                                                    setDeleting(null),
                                            },
                                        )
                                    }
                                >
                                    {t('channels.templates.delete.submit')}
                                </Button>
                            </DialogFooter>
                        </>
                    ) : null}
                </DialogContent>
            </Dialog>
        </>
    );
}

TemplatesIndex.layout = () => ({
    breadcrumbs: [
        { label: translate('channels.title'), href: channelRoutes.index().url },
        {
            label: translate('channels.templates.title'),
            href: channelRoutes.templates.index().url,
        },
    ],
});
