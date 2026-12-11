import { Head, Link } from '@inertiajs/react';
import {
    AlertTriangle,
    CheckCircle2,
    Download,
    FileSpreadsheet,
    Loader2,
    RefreshCw,
    Upload,
    XCircle,
} from 'lucide-react';
import * as React from 'react';
import { http, HttpError } from '@/components/commerce/http';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardDescription,
    CardTitle,
    CardTitles,
} from '@/components/ui/card';
import { FileDropzone } from '@/components/ui/file-dropzone';
import { PageHeader } from '@/components/ui/page-header';
import { Stepper } from '@/components/ui/stepper';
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
import { formatBDT, formatNumber, formatRelativeShort } from '@/lib/format';
import { cn } from '@/lib/utils';
import { index } from '@/routes/commerce/products';
import {
    preview as previewRoute,
    show as showImport,
    store as storeImport,
    template,
} from '@/routes/commerce/products/import';

type ImportRow = {
    row: number;
    name: string;
    sku: string | null;
    price_minor: number | null;
    price_raw: string;
    stock: number | null;
    stock_raw: string;
    options: Record<string, string>;
    category: string | null;
    valid: boolean;
    action: 'create' | 'update';
    errors: string[];
    warnings: string[];
};
type Preview = {
    total_rows: number;
    columns: string[];
    rows: ImportRow[];
    summary: {
        valid: number;
        invalid: number;
        create: number;
        update: number;
        warnings: number;
    };
};
type ImportRecord = {
    id: string;
    status: 'pending' | 'processing' | 'completed' | 'failed';
    file_name: string;
    total_rows: number;
    created_count: number;
    updated_count: number;
    skipped_count: number;
    created_at: string;
};
type Props = {
    recent: { data: ImportRecord[] } | ImportRecord[];
    columns: string[];
};

/** CSV import: upload → column check → validation preview (Figma 34:132890 / 34:133503) → import (queued if large). */
export default function ProductImport(props: Props) {
    const t = useT();
    const recent = Array.isArray(props.recent)
        ? props.recent
        : props.recent.data;
    const [file, setFile] = React.useState<File | null>(null);
    const [preview, setPreview] = React.useState<Preview | null>(null);
    const [loading, setLoading] = React.useState(false);
    const [error, setError] = React.useState<string | null>(null);
    const [job, setJob] = React.useState<ImportRecord | null>(null);
    const [filter, setFilter] = React.useState<'all' | 'errors'>('all');

    const step = job ? 3 : preview ? 2 : 1;

    const choose = async (f: File) => {
        setFile(f);
        setPreview(null);
        setError(null);
        setLoading(true);
        const fd = new FormData();
        fd.append('file', f);

        try {
            setPreview(await http<Preview>(previewRoute().url, { body: fd }));
        } catch (e) {
            setError(
                e instanceof HttpError
                    ? (e.body?.errors?.file?.[0] ?? e.message)
                    : (e as Error).message,
            );
        } finally {
            setLoading(false);
        }
    };

    const start = async () => {
        if (!file) {
            return;
        }

        setLoading(true);
        const fd = new FormData();
        fd.append('file', file);

        try {
            const r = await http<{ data: ImportRecord }>(storeImport().url, {
                body: fd,
            });
            setJob(r.data);
        } catch (e) {
            setError((e as Error).message);
        } finally {
            setLoading(false);
        }
    };

    // Poll a queued import until it finishes.
    React.useEffect(() => {
        if (!job || job.status === 'completed' || job.status === 'failed') {
            return;
        }

        const id = setInterval(() => {
            http<{ data: ImportRecord }>(showImport(job.id).url)
                .then((r) => setJob(r.data))
                .catch(() => undefined);
        }, 2000);

        return () => clearInterval(id);
    }, [job]);

    const rows = (preview?.rows ?? []).filter(
        (r) => filter === 'all' || !r.valid || r.warnings.length > 0,
    );
    const missing = preview
        ? ['name', 'price'].filter((c) => !preview.columns.includes(c))
        : [];

    return (
        <>
            <Head title={t('commerce.import.title')} />
            <div className="flex flex-col gap-6">
                <PageHeader
                    title={t('commerce.import.title')}
                    description={t('commerce.import.subtitle')}
                    actions={
                        <Button variant="secondary" asChild>
                            <a href={template().url}>
                                <Download />
                                {t('commerce.import.template')}
                            </a>
                        </Button>
                    }
                />

                <Card elevation="xs" className="overflow-x-auto">
                    <Stepper
                        className="min-w-[520px]"
                        formatNumber={(n) => formatNumber(n)}
                        label={t('commerce.import.steps')}
                        steps={[
                            {
                                title: t('commerce.import.step_upload'),
                                status: step > 1 ? 'complete' : 'current',
                            },
                            {
                                title: t('commerce.import.step_review'),
                                status:
                                    step > 2
                                        ? 'complete'
                                        : step === 2
                                          ? 'current'
                                          : 'upcoming',
                            },
                            {
                                title: t('commerce.import.step_done'),
                                status:
                                    job?.status === 'completed'
                                        ? 'complete'
                                        : step === 3
                                          ? 'current'
                                          : 'upcoming',
                            },
                        ]}
                    />
                </Card>

                {error ? (
                    <Alert
                        type="error"
                        title={error}
                        onDismiss={() => setError(null)}
                    />
                ) : null}

                {step === 1 ? (
                    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
                        <Card elevation="xs">
                            <FileDropzone
                                accept=".csv,text/csv,.txt"
                                onFiles={(f) => f[0] && void choose(f[0])}
                                title={
                                    loading
                                        ? t('commerce.import.reading')
                                        : t('commerce.import.drop')
                                }
                                hint={t('commerce.import.drop_hint')}
                            />
                        </Card>
                        <Card elevation="xs">
                            <CardTitles>
                                <CardTitle>
                                    {t('commerce.import.columns')}
                                </CardTitle>
                                <CardDescription>
                                    {t('commerce.import.columns_hint')}
                                </CardDescription>
                            </CardTitles>
                            <ul className="flex flex-wrap gap-1.5">
                                {props.columns.map((c) => (
                                    <li key={c}>
                                        <Badge
                                            tone={
                                                c === 'name' || c === 'price'
                                                    ? 'brand'
                                                    : 'neutral'
                                            }
                                            size="sm"
                                        >
                                            {c}
                                            {c === 'name' || c === 'price'
                                                ? ' *'
                                                : ''}
                                        </Badge>
                                    </li>
                                ))}
                            </ul>
                            <ul className="flex flex-col gap-1.5 text-body-sm text-secondary">
                                <li>• {t('commerce.import.tip_bangla')}</li>
                                <li>• {t('commerce.import.tip_variants')}</li>
                                <li>• {t('commerce.import.tip_sku')}</li>
                            </ul>
                        </Card>
                    </div>
                ) : null}

                {step === 2 && preview ? (
                    <>
                        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                            <Summary
                                icon={<FileSpreadsheet />}
                                label={t('commerce.import.total')}
                                value={preview.total_rows}
                            />
                            <Summary
                                icon={<CheckCircle2 />}
                                tone="success"
                                label={t('commerce.import.create')}
                                value={preview.summary.create}
                            />
                            <Summary
                                icon={<RefreshCw />}
                                tone="info"
                                label={t('commerce.import.update')}
                                value={preview.summary.update}
                            />
                            <Summary
                                icon={<XCircle />}
                                tone="danger"
                                label={t('commerce.import.invalid')}
                                value={preview.summary.invalid}
                            />
                        </div>
                        {missing.length > 0 ? (
                            <Alert
                                type="error"
                                title={t('commerce.import.missing_columns', {
                                    columns: missing.join(', '),
                                })}
                            />
                        ) : null}
                        {preview.summary.warnings > 0 ? (
                            <Alert
                                type="warning"
                                title={t('commerce.import.warnings', {
                                    count: formatNumber(
                                        preview.summary.warnings,
                                    ),
                                })}
                            />
                        ) : null}
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="me-auto text-body-sm text-secondary">
                                {file?.name} ·{' '}
                                {t('commerce.import.detected', {
                                    columns: preview.columns.join(', '),
                                })}
                            </span>
                            <Button
                                size="sm"
                                variant={
                                    filter === 'all' ? 'brand-subtle' : 'ghost'
                                }
                                onClick={() => setFilter('all')}
                            >
                                {t('commerce.common.all')}
                            </Button>
                            <Button
                                size="sm"
                                variant={
                                    filter === 'errors'
                                        ? 'brand-subtle'
                                        : 'ghost'
                                }
                                onClick={() => setFilter('errors')}
                            >
                                {t('commerce.import.only_issues')}
                            </Button>
                        </div>
                        <TableContainer>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead className="w-14">
                                            {t('commerce.import.row')}
                                        </TableHead>
                                        <TableHead>
                                            {t('commerce.products.col.product')}
                                        </TableHead>
                                        <TableHead>SKU</TableHead>
                                        <TableHead>
                                            {t('commerce.products.col.price')}
                                        </TableHead>
                                        <TableHead>
                                            {t('commerce.products.col.stock')}
                                        </TableHead>
                                        <TableHead>
                                            {t('commerce.import.result')}
                                        </TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {rows.slice(0, 200).map((r) => (
                                        <TableRow
                                            key={r.row}
                                            className={cn(
                                                !r.valid &&
                                                    'bg-danger-subtle/40',
                                            )}
                                        >
                                            <TableCell className="text-caption text-tertiary tabular">
                                                {formatNumber(r.row)}
                                            </TableCell>
                                            <TableCell>
                                                <div className="max-w-64 truncate text-label text-primary">
                                                    {r.name || '—'}
                                                </div>
                                                <div className="text-caption text-tertiary">
                                                    {[
                                                        r.category,
                                                        ...Object.values(
                                                            r.options,
                                                        ),
                                                    ]
                                                        .filter(Boolean)
                                                        .join(' · ')}
                                                </div>
                                            </TableCell>
                                            <TableCell className="font-mono text-caption">
                                                {r.sku ?? '—'}
                                            </TableCell>
                                            <TableCell className="tabular">
                                                {r.price_minor !== null ? (
                                                    formatBDT(r.price_minor)
                                                ) : (
                                                    <span className="text-danger-text">
                                                        {r.price_raw || '—'}
                                                    </span>
                                                )}
                                                {r.price_raw &&
                                                r.price_minor !== null &&
                                                r.price_raw !==
                                                    String(
                                                        r.price_minor / 100,
                                                    ) ? (
                                                    <div className="text-caption text-tertiary">
                                                        “{r.price_raw}”
                                                    </div>
                                                ) : null}
                                            </TableCell>
                                            <TableCell className="tabular">
                                                {r.stock !== null ? (
                                                    formatNumber(r.stock)
                                                ) : r.stock_raw ? (
                                                    <span className="text-danger-text">
                                                        {r.stock_raw}
                                                    </span>
                                                ) : (
                                                    '—'
                                                )}
                                            </TableCell>
                                            <TableCell>
                                                {r.valid ? (
                                                    <Badge
                                                        tone={
                                                            r.action ===
                                                            'update'
                                                                ? 'info'
                                                                : 'success'
                                                        }
                                                        size="sm"
                                                    >
                                                        {t(
                                                            `commerce.import.action.${r.action}`,
                                                        )}
                                                    </Badge>
                                                ) : (
                                                    <Badge
                                                        tone="danger"
                                                        size="sm"
                                                    >
                                                        {t(
                                                            'commerce.import.skip',
                                                        )}
                                                    </Badge>
                                                )}
                                                {[
                                                    ...r.errors,
                                                    ...r.warnings,
                                                ].map((m, i) => (
                                                    <div
                                                        key={i}
                                                        className={cn(
                                                            'mt-1 flex items-start gap-1 text-caption',
                                                            i < r.errors.length
                                                                ? 'text-danger-text'
                                                                : 'text-warning-text',
                                                        )}
                                                    >
                                                        <AlertTriangle className="mt-0.5 size-3 shrink-0" />
                                                        {m}
                                                    </div>
                                                ))}
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </TableContainer>
                        <div className="flex flex-wrap items-center justify-end gap-2">
                            <Button
                                variant="ghost"
                                onClick={() => {
                                    setPreview(null);
                                    setFile(null);
                                }}
                            >
                                {t('commerce.import.choose_other')}
                            </Button>
                            <Button
                                leadingIcon={<Upload />}
                                loading={loading}
                                disabled={
                                    preview.summary.valid === 0 ||
                                    missing.length > 0
                                }
                                onClick={() => void start()}
                            >
                                {t('commerce.import.start', {
                                    count: formatNumber(preview.summary.valid),
                                })}
                            </Button>
                        </div>
                    </>
                ) : null}

                {job ? (
                    <Card
                        elevation="xs"
                        className="items-center py-10 text-center"
                    >
                        {job.status === 'completed' ? (
                            <CheckCircle2 className="size-10 text-success-text" />
                        ) : job.status === 'failed' ? (
                            <XCircle className="size-10 text-danger-text" />
                        ) : (
                            <Loader2 className="size-10 animate-spin text-brand" />
                        )}
                        <div className="text-h3 text-primary">
                            {t(`commerce.import.status.${job.status}`)}
                        </div>
                        <p className="text-body-sm text-secondary">
                            {t('commerce.import.result_line', {
                                created: formatNumber(job.created_count),
                                updated: formatNumber(job.updated_count),
                                skipped: formatNumber(job.skipped_count),
                            })}
                        </p>
                        {job.status === 'completed' ? (
                            <Button asChild>
                                <Link href={index().url}>
                                    {t('commerce.import.view_products')}
                                </Link>
                            </Button>
                        ) : null}
                    </Card>
                ) : null}

                {recent.length > 0 && step === 1 ? (
                    <Card elevation="xs">
                        <CardTitle>{t('commerce.import.recent')}</CardTitle>
                        <ul className="divide-y divide-subtle">
                            {recent.map((r) => (
                                <li
                                    key={r.id}
                                    className="flex items-center gap-3 py-2 text-body-sm"
                                >
                                    <FileSpreadsheet className="size-4 text-tertiary" />
                                    <span className="min-w-0 flex-1 truncate text-primary">
                                        {r.file_name}
                                    </span>
                                    <span className="text-secondary">
                                        {t('commerce.import.result_line', {
                                            created: formatNumber(
                                                r.created_count,
                                            ),
                                            updated: formatNumber(
                                                r.updated_count,
                                            ),
                                            skipped: formatNumber(
                                                r.skipped_count,
                                            ),
                                        })}
                                    </span>
                                    <Badge
                                        size="sm"
                                        tone={
                                            r.status === 'completed'
                                                ? 'success'
                                                : r.status === 'failed'
                                                  ? 'danger'
                                                  : 'neutral'
                                        }
                                    >
                                        {t(
                                            `commerce.import.status.${r.status}`,
                                        )}
                                    </Badge>
                                    <span className="text-caption text-tertiary">
                                        {formatRelativeShort(r.created_at)}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    </Card>
                ) : null}
            </div>
        </>
    );
}

function Summary({
    icon,
    label,
    value,
    tone = 'neutral',
}: {
    icon: React.ReactNode;
    label: string;
    value: number;
    tone?: 'neutral' | 'success' | 'info' | 'danger';
}) {
    const cls = {
        neutral: 'bg-subtle text-secondary',
        success: 'bg-success-subtle text-success-text',
        info: 'bg-info-subtle text-info-text',
        danger: 'bg-danger-subtle text-danger-text',
    }[tone];

    return (
        <div className="flex items-center gap-3 rounded-lg border border-default bg-surface p-4 shadow-xs">
            <span
                className={cn(
                    'flex size-9 items-center justify-center rounded-md [&_svg]:size-4',
                    cls,
                )}
            >
                {icon}
            </span>
            <div>
                <div className="text-h3 text-primary tabular">
                    {formatNumber(value)}
                </div>
                <div className="text-caption text-secondary">{label}</div>
            </div>
        </div>
    );
}

ProductImport.layout = () => ({
    breadcrumbs: [
        { label: translate('commerce.nav.orders_products') },
        { label: translate('commerce.nav.products'), href: index().url },
        { label: translate('commerce.import.title') },
    ],
    content: 'wide',
});
