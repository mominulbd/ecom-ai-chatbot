import { Head, useForm } from '@inertiajs/react';
import {
    Check,
    History,
    Lock,
    Pencil,
    Plus,
    Trash2,
    TriangleAlert,
} from 'lucide-react';
import * as React from 'react';
import { Alert } from '@/components/ui/alert';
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
import { Field } from '@/components/ui/field';
import { IconButton } from '@/components/ui/icon-button';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { SegmentedControl } from '@/components/ui/segmented-control';
import {
    Sheet,
    SheetBody,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
} from '@/components/ui/sheet';
import {
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { date, num, relative, time } from '@/components/workspace/admin/format';
import { Panel } from '@/components/workspace/admin/ui';
import { update } from '@/routes/admin/settings';

type PriceRow = {
    model: string;
    provider: string | null;
    input: number;
    output: number;
    cached_input: number | null;
    audio_minute: number | null;
};

type Setting = {
    key: string;
    field: string;
    group: string;
    type: 'float' | 'int' | 'string' | 'price_table';
    label: string;
    hint: string | null;
    value: unknown;
    default: unknown;
    is_default: boolean;
    updated_at: string | null;
    updated_by: string | null;
};

type Change = {
    id: string;
    key: string;
    label: string;
    changes: string[];
    reason: string;
    actor: { name: string; email: string } | null;
    created_at: string;
};

type Props = {
    groups: Record<string, string>;
    settings: Setting[];
    history: Change[];
    can_edit: boolean;
};

/** Editable price row: numbers as strings while typing ('' = not set). */
type PriceDraft = {
    model: string;
    provider: string;
    input: string;
    output: string;
    cached_input: string;
    audio_minute: string;
};

type FormData = {
    llm_prices: PriceDraft[];
    fx_bdt_per_usd: string;
    whatsapp_onboarding_cap: string;
    vat_rate_percent: string;
    invoice_seller_bin: string;
    reason: string;
};

type FieldName = Exclude<keyof FormData, 'reason'>;

const str = (v: unknown): string =>
    typeof v === 'string' || typeof v === 'number' ? String(v) : '';

const toDraft = (rows: PriceRow[]): PriceDraft[] =>
    rows.map((r) => ({
        model: r.model,
        provider: str(r.provider),
        input: str(r.input),
        output: str(r.output),
        cached_input: str(r.cached_input),
        audio_minute: str(r.audio_minute),
    }));

/** Compare drafts by value, so "0.40" and "0.4" count as the same price. */
const sameNum = (a: string, b: string) =>
    a.trim() === b.trim() ||
    (a.trim() !== '' && b.trim() !== '' && Number(a) === Number(b));

const samePrices = (a: PriceDraft[], b: PriceDraft[]) =>
    a.length === b.length &&
    a.every(
        (r, i) =>
            r.model.trim() === b[i].model.trim() &&
            r.provider.trim() === b[i].provider.trim() &&
            sameNum(r.input, b[i].input) &&
            sameNum(r.output, b[i].output) &&
            sameNum(r.cached_input, b[i].cached_input) &&
            sameNum(r.audio_minute, b[i].audio_minute),
    );

/** "$0.40", "$0.006", "$12.50": at least 2 decimals, up to 4 for sub-cent prices. */
function money(v: string): string {
    if (v.trim() === '') {
        return '—';
    }

    const n = Number(v);

    if (!Number.isFinite(n)) {
        return v;
    }

    const fixed = n.toFixed(4).replace(/0{1,2}$/, '');

    return `$${fixed}`;
}

const PROVIDERS: Record<string, string> = {
    openai: 'OpenAI',
    anthropic: 'Anthropic',
    gemini: 'Google',
    xai: 'xAI',
};

/** Admin console · Platform settings (Figma 40:34154). */
export default function AdminPlatformSettings({
    groups,
    settings,
    history,
    can_edit,
}: Props) {
    const byKey = React.useMemo(
        () => Object.fromEntries(settings.map((s) => [s.key, s])),
        [settings],
    );

    const initial = React.useMemo<Omit<FormData, 'reason'>>(
        () => ({
            llm_prices: toDraft(
                (byKey['llm.prices']?.value as PriceRow[]) ?? [],
            ),
            fx_bdt_per_usd: str(byKey['fx.bdt_per_usd']?.value),
            whatsapp_onboarding_cap: str(
                byKey['whatsapp.onboarding_cap']?.value,
            ),
            vat_rate_percent: str(byKey['vat.rate_percent']?.value),
            invoice_seller_bin: str(byKey['invoice.seller_bin']?.value),
        }),
        [byKey],
    );

    const form = useForm<FormData>({ ...initial, reason: '' });
    const [tab, setTab] = React.useState('rates');
    const [editingPrices, setEditingPrices] = React.useState(false);
    const [confirming, setConfirming] = React.useState(false);
    const [historyOpen, setHistoryOpen] = React.useState(false);

    // Reset the form to the server values after every successful save (props change).
    React.useEffect(() => {
        form.setDefaults({ ...initial, reason: '' });
        form.setData({ ...initial, reason: '' });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [initial]);

    const dirty: FieldName[] = (Object.keys(initial) as FieldName[]).filter(
        (f) =>
            f === 'llm_prices'
                ? !samePrices(form.data.llm_prices, initial.llm_prices)
                : !sameNum(form.data[f], initial[f]),
    );

    const fieldLabel = (f: FieldName) =>
        settings.find((s) => s.field === f)?.label ?? f;

    const discard = () => {
        form.setData({ ...initial, reason: '' });
        form.clearErrors();
        setEditingPrices(false);
    };

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        form.transform((data) => ({
            reason: data.reason,
            ...Object.fromEntries(dirty.map((f) => [f, data[f]])),
        }));
        form.submit(update(), {
            preserveScroll: true,
            onSuccess: () => {
                setConfirming(false);
                setEditingPrices(false);
            },
            onError: (errors) => {
                // Field errors live on the page; keep the dialog open only for a reason error.
                if (!errors.reason) {
                    setConfirming(false);
                }
            },
        });
    };

    const errorCount = Object.keys(form.errors).filter(
        (k) => k !== 'reason',
    ).length;

    const llm = byKey['llm.prices'];
    const fx = byKey['fx.bdt_per_usd'];
    const vat = byKey['vat.rate_percent'];
    const bin = byKey['invoice.seller_bin'];
    const cap = byKey['whatsapp.onboarding_cap'];

    const fxCard = (
        <FxTaxCard
            form={form}
            fx={fx}
            vat={vat}
            bin={bin}
            disabled={!can_edit}
            dirty={dirty}
        />
    );
    const limitsCard = (
        <LimitsCard form={form} cap={cap} disabled={!can_edit} dirty={dirty} />
    );
    const pricesCard = (
        <PriceTableCard
            form={form}
            setting={llm}
            initial={initial.llm_prices}
            editing={editingPrices && can_edit}
            canEdit={can_edit}
            onEdit={() => setEditingPrices((v) => !v)}
            dirty={dirty.includes('llm_prices')}
        />
    );

    return (
        <>
            <Head title="Platform settings · Admin" />
            <PageHeader
                title="Platform settings"
                description="Config used for cost, billing and legal. Every change is versioned, takes effect immediately and needs a reason."
                actions={
                    <>
                        <Button
                            variant="secondary"
                            leadingIcon={<History />}
                            onClick={() => setHistoryOpen(true)}
                        >
                            Change history
                        </Button>
                        {can_edit ? (
                            <Button
                                leadingIcon={<Check />}
                                disabled={dirty.length === 0}
                                onClick={() => setConfirming(true)}
                            >
                                Save changes
                            </Button>
                        ) : null}
                    </>
                }
            />

            <Tabs value={tab} onValueChange={setTab} className="gap-6">
                <TabsList>
                    {Object.entries(groups).map(([key, label]) => (
                        <TabsTrigger
                            key={key}
                            value={key}
                            count={
                                settings.filter(
                                    (s) =>
                                        s.group === key &&
                                        dirty.includes(s.field as FieldName),
                                ).length || undefined
                            }
                        >
                            {label}
                        </TabsTrigger>
                    ))}
                </TabsList>

                {!can_edit ? (
                    <Alert
                        type="neutral"
                        icon={
                            <Lock className="size-5 shrink-0 text-secondary" />
                        }
                        title="View only"
                        description="Only a Super Admin can change platform settings. Ask one to make the change; it will show up in the change history."
                    />
                ) : dirty.length > 0 ? (
                    <Alert
                        type="warning"
                        icon={
                            <TriangleAlert className="size-5 shrink-0 text-warning" />
                        }
                        title={`${num(dirty.length)} unsaved ${dirty.length === 1 ? 'change' : 'changes'}`}
                        description={`${dirty.map(fieldLabel).join(', ')}. Changes apply to cost estimates, invoices and onboarding as soon as you save.`}
                        action={
                            <span className="flex items-center gap-3">
                                <button
                                    type="button"
                                    className="text-label text-secondary hover:text-primary"
                                    onClick={discard}
                                >
                                    Discard
                                </button>
                                <button
                                    type="button"
                                    className="text-label text-warning-text hover:underline"
                                    onClick={() => setConfirming(true)}
                                >
                                    Review & save
                                </button>
                            </span>
                        }
                    />
                ) : null}

                {errorCount > 0 ? (
                    <Alert
                        type="error"
                        title="Some values are not valid"
                        description="Fix the highlighted fields, then save again. Nothing was changed."
                    />
                ) : null}

                <TabsContent value="rates" className="flex flex-col gap-6">
                    {pricesCard}
                    <div className="grid items-start gap-6 lg:grid-cols-2">
                        {fxCard}
                        {limitsCard}
                    </div>
                </TabsContent>
                <TabsContent value="limits">
                    <div className="grid items-start gap-6 lg:grid-cols-2">
                        {limitsCard}
                    </div>
                </TabsContent>
                <TabsContent value="tax">
                    <div className="grid items-start gap-6 lg:grid-cols-2">
                        {fxCard}
                    </div>
                </TabsContent>
            </Tabs>

            <Dialog
                open={confirming}
                onOpenChange={(o) => {
                    setConfirming(o);
                    if (!o) {
                        form.setData('reason', '');
                    }
                }}
            >
                <DialogContent size="sm" lang="en">
                    <form className="flex min-h-0 flex-col" onSubmit={submit}>
                        <DialogHeader>
                            <DialogTitle>Save platform settings</DialogTitle>
                            <DialogDescription className="text-body-sm">
                                These values apply to every tenant right away.
                                The change is versioned and audited.
                            </DialogDescription>
                        </DialogHeader>
                        <DialogBody className="flex flex-col gap-4">
                            <ul className="flex flex-col gap-2 rounded-md border border-default bg-subtle p-3">
                                {dirty.map((f) => (
                                    <li
                                        key={f}
                                        className="flex items-center justify-between gap-3 text-body-sm"
                                    >
                                        <span className="text-primary">
                                            {fieldLabel(f)}
                                        </span>
                                        <span className="truncate font-mono-id text-caption text-secondary">
                                            {f === 'llm_prices'
                                                ? `${num(form.data.llm_prices.length)} models`
                                                : `${initial[f] || '—'} → ${form.data[f] || '—'}`}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                            <Field
                                label="Reason (audited)"
                                hint="E.g. “Bangladesh Bank rate on 15 Dec” or “Anthropic price change”."
                                error={form.errors.reason}
                            >
                                <Textarea
                                    value={form.data.reason}
                                    onChange={(e) =>
                                        form.setData('reason', e.target.value)
                                    }
                                    rows={3}
                                    maxLength={500}
                                    required
                                    invalid={!!form.errors.reason}
                                />
                            </Field>
                        </DialogBody>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="secondary"
                                onClick={() => setConfirming(false)}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                loading={form.processing}
                                disabled={form.data.reason.trim().length < 5}
                            >
                                Save {num(dirty.length)}{' '}
                                {dirty.length === 1 ? 'change' : 'changes'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            <HistorySheet
                open={historyOpen}
                onOpenChange={setHistoryOpen}
                history={history}
            />
        </>
    );
}

AdminPlatformSettings.layout = {
    breadcrumbs: [{ label: 'Platform settings' }],
};

/* ------------------------------------------------------------------ Cards */

type Form = ReturnType<typeof useForm<FormData>>;

function SourceLine({ setting }: { setting?: Setting }) {
    if (!setting) {
        return null;
    }

    return setting.is_default ? (
        <Badge tone="neutral" size="sm" className="self-start">
            Default
        </Badge>
    ) : (
        <span className="self-start text-caption text-tertiary">
            Updated {relative(setting.updated_at)}
            {setting.updated_by ? ` by ${setting.updated_by}` : ''}
        </span>
    );
}

function ChangedBadge({ show }: { show: boolean }) {
    return show ? (
        <Badge tone="info" size="sm">
            Unsaved
        </Badge>
    ) : null;
}

function PriceTableCard({
    form,
    setting,
    initial,
    editing,
    canEdit,
    onEdit,
    dirty,
}: {
    form: Form;
    setting?: Setting;
    initial: PriceDraft[];
    editing: boolean;
    canEdit: boolean;
    onEdit: () => void;
    dirty: boolean;
}) {
    const rows = form.data.llm_prices;
    const errors = form.errors as Record<string, string | undefined>;
    const original = Object.fromEntries(initial.map((r) => [r.model, r]));

    const setRow = (i: number, patch: Partial<PriceDraft>) =>
        form.setData(
            'llm_prices',
            rows.map((r, j) => (j === i ? { ...r, ...patch } : r)),
        );

    const cellChanged = (r: PriceDraft, k: keyof PriceDraft) => {
        const o = original[r.model];

        return !o || !sameNum(o[k], r[k]);
    };

    const rowErrors = Object.entries(errors)
        .filter(([k, v]) => k.startsWith('llm_prices') && v)
        .map(([, v]) => v as string);

    const priceCell = (
        r: PriceDraft,
        i: number,
        k: 'input' | 'output' | 'cached_input' | 'audio_minute',
        muted = false,
    ) =>
        editing ? (
            <Input
                size="sm"
                inputMode="decimal"
                value={r[k]}
                onChange={(e) => setRow(i, { [k]: e.target.value })}
                prefix="$"
                placeholder={k === 'input' || k === 'output' ? '0.00' : '—'}
                invalid={!!errors[`llm_prices.${i}.${k}`]}
                aria-label={`${r.model || 'New model'} ${k.replace('_', ' ')} price`}
                containerClassName="w-28"
                className="font-mono-id"
            />
        ) : (
            <span
                className={cn(
                    'font-mono-id text-body-sm tabular',
                    cellChanged(r, k)
                        ? 'text-brand-text'
                        : muted
                          ? 'text-tertiary'
                          : 'text-primary',
                )}
            >
                {money(r[k])}
            </span>
        );

    return (
        <Panel
            title={
                <span className="flex items-center gap-2">
                    LLM price table <ChangedBadge show={dirty} />
                </span>
            }
            description={
                <span className="flex flex-wrap items-center gap-2">
                    <span>
                        USD per 1M tokens · audio per minute · used for Usage &
                        AI cost and margin
                    </span>
                    <SourceLine setting={setting} />
                </span>
            }
            action={
                canEdit ? (
                    <Button
                        variant="ghost"
                        size="sm"
                        leadingIcon={editing ? <Check /> : <Pencil />}
                        onClick={onEdit}
                    >
                        {editing ? 'Done' : 'Edit'}
                    </Button>
                ) : null
            }
            className="gap-4"
        >
            {rows.length === 0 ? (
                <EmptyState
                    size="sm"
                    title="No model prices"
                    description="AI calls are costed at $0 until a price is added."
                    actions={
                        canEdit ? (
                            <Button
                                size="sm"
                                variant="secondary"
                                leadingIcon={<Plus />}
                                onClick={() => {
                                    if (!editing) {
                                        onEdit();
                                    }

                                    form.setData('llm_prices', [
                                        {
                                            model: '',
                                            provider: '',
                                            input: '',
                                            output: '',
                                            cached_input: '',
                                            audio_minute: '',
                                        },
                                    ]);
                                }}
                            >
                                Add model
                            </Button>
                        ) : null
                    }
                />
            ) : (
                <TableContainer className="bg-surface">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Model</TableHead>
                                <TableHead>Provider</TableHead>
                                <TableHead align="end">Input / 1M</TableHead>
                                <TableHead align="end">Output / 1M</TableHead>
                                <TableHead align="end">Cached / 1M</TableHead>
                                <TableHead align="end">Audio / min</TableHead>
                                {editing ? (
                                    <TableHead className="w-12">
                                        <span className="sr-only">Remove</span>
                                    </TableHead>
                                ) : null}
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {rows.map((r, i) => (
                                <TableRow
                                    key={i}
                                    className={editing ? 'h-14' : 'h-10'}
                                >
                                    <TableCell>
                                        {editing ? (
                                            <Input
                                                size="sm"
                                                value={r.model}
                                                onChange={(e) =>
                                                    setRow(i, {
                                                        model: e.target.value,
                                                    })
                                                }
                                                placeholder="model-id"
                                                invalid={
                                                    !!errors[
                                                        `llm_prices.${i}.model`
                                                    ]
                                                }
                                                aria-label="Model id"
                                                containerClassName="min-w-48"
                                                className="font-mono-id"
                                            />
                                        ) : (
                                            <span className="flex items-center gap-2">
                                                <span className="font-mono-id text-body-sm text-primary">
                                                    {r.model}
                                                </span>
                                                {!original[r.model] ? (
                                                    <Badge
                                                        tone="info"
                                                        size="sm"
                                                    >
                                                        New
                                                    </Badge>
                                                ) : null}
                                            </span>
                                        )}
                                    </TableCell>
                                    <TableCell className="text-body-sm text-secondary">
                                        {editing ? (
                                            <Input
                                                size="sm"
                                                value={r.provider}
                                                onChange={(e) =>
                                                    setRow(i, {
                                                        provider:
                                                            e.target.value,
                                                    })
                                                }
                                                placeholder="auto"
                                                aria-label="Provider"
                                                containerClassName="w-28"
                                            />
                                        ) : (
                                            (PROVIDERS[r.provider] ??
                                            (r.provider || '—'))
                                        )}
                                    </TableCell>
                                    <TableCell align="end">
                                        {priceCell(r, i, 'input')}
                                    </TableCell>
                                    <TableCell align="end">
                                        {priceCell(r, i, 'output')}
                                    </TableCell>
                                    <TableCell align="end">
                                        {priceCell(r, i, 'cached_input', true)}
                                    </TableCell>
                                    <TableCell align="end">
                                        {priceCell(r, i, 'audio_minute', true)}
                                    </TableCell>
                                    {editing ? (
                                        <TableCell>
                                            <IconButton
                                                label={`Remove ${r.model || 'row'}`}
                                                icon={<Trash2 />}
                                                variant="ghost"
                                                size="sm"
                                                onClick={() =>
                                                    form.setData(
                                                        'llm_prices',
                                                        rows.filter(
                                                            (_, j) => j !== i,
                                                        ),
                                                    )
                                                }
                                            />
                                        </TableCell>
                                    ) : null}
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </TableContainer>
            )}

            {editing && rows.length > 0 ? (
                <div className="flex items-center justify-between gap-3">
                    <Button
                        variant="secondary"
                        size="sm"
                        leadingIcon={<Plus />}
                        onClick={() =>
                            form.setData('llm_prices', [
                                ...rows,
                                {
                                    model: '',
                                    provider: '',
                                    input: '',
                                    output: '',
                                    cached_input: '',
                                    audio_minute: '',
                                },
                            ])
                        }
                    >
                        Add model
                    </Button>
                    <span className="text-caption text-tertiary">
                        Leave cached or audio empty when the model has no such
                        price. Rows in the versioned model_prices table still
                        take precedence.
                    </span>
                </div>
            ) : null}

            {rowErrors.length > 0 ? (
                <p className="text-caption text-danger-text" role="alert">
                    {rowErrors[0]}
                    {rowErrors.length > 1
                        ? ` (and ${num(rowErrors.length - 1)} more)`
                        : ''}
                </p>
            ) : null}
        </Panel>
    );
}

function FxTaxCard({
    form,
    fx,
    vat,
    bin,
    disabled,
    dirty,
}: {
    form: Form;
    fx?: Setting;
    vat?: Setting;
    bin?: Setting;
    disabled: boolean;
    dirty: FieldName[];
}) {
    const rate = Number(form.data.fx_bdt_per_usd);
    const preview =
        Number.isFinite(rate) && rate > 0
            ? `$10 of AI spend shows as ৳${num(rate * 10, 2)}`
            : 'Enter a rate to preview the conversion';

    return (
        <Panel
            title={
                <span className="flex items-center gap-2">
                    FX & tax
                    <ChangedBadge
                        show={dirty.some((d) =>
                            [
                                'fx_bdt_per_usd',
                                'vat_rate_percent',
                                'invoice_seller_bin',
                            ].includes(d),
                        )}
                    />
                </span>
            }
            className="gap-4"
        >
            <div className="grid gap-4 sm:grid-cols-2">
                <Field
                    label={fx?.label ?? 'USD → BDT rate'}
                    hint={fx?.hint ?? undefined}
                    error={form.errors.fx_bdt_per_usd}
                >
                    <Input
                        inputMode="decimal"
                        value={form.data.fx_bdt_per_usd}
                        onChange={(e) =>
                            form.setData('fx_bdt_per_usd', e.target.value)
                        }
                        prefix="৳"
                        trailing={
                            <span className="text-caption text-tertiary">
                                per $1
                            </span>
                        }
                        disabled={disabled}
                        invalid={!!form.errors.fx_bdt_per_usd}
                        className="tabular"
                    />
                </Field>
                <div className="flex flex-col gap-1.5">
                    <span className="text-label text-primary">Preview</span>
                    <div className="flex h-10 items-center rounded-md border border-dashed border-default bg-subtle px-3 text-body-sm text-secondary tabular">
                        {preview}
                    </div>
                    <SourceLine setting={fx} />
                </div>
                <Field
                    label={vat?.label ?? 'VAT rate (%)'}
                    hint={vat?.hint ?? undefined}
                    error={form.errors.vat_rate_percent}
                >
                    <Input
                        inputMode="decimal"
                        value={form.data.vat_rate_percent}
                        onChange={(e) =>
                            form.setData('vat_rate_percent', e.target.value)
                        }
                        trailing={
                            <span className="text-caption text-tertiary">
                                %
                            </span>
                        }
                        disabled={disabled}
                        invalid={!!form.errors.vat_rate_percent}
                        className="tabular"
                    />
                </Field>
                <Field
                    label={bin?.label ?? 'Company BIN'}
                    hint={bin?.hint ?? undefined}
                    error={form.errors.invoice_seller_bin}
                >
                    <Input
                        value={form.data.invoice_seller_bin}
                        onChange={(e) =>
                            form.setData('invoice_seller_bin', e.target.value)
                        }
                        placeholder="000000000-0000"
                        disabled={disabled}
                        invalid={!!form.errors.invoice_seller_bin}
                        className="font-mono-id"
                    />
                </Field>
            </div>
        </Panel>
    );
}

function LimitsCard({
    form,
    cap,
    disabled,
    dirty,
}: {
    form: Form;
    cap?: Setting;
    disabled: boolean;
    dirty: FieldName[];
}) {
    const value = form.data.whatsapp_onboarding_cap === '200' ? '200' : '10';

    return (
        <Panel
            title={
                <span className="flex items-center gap-2">
                    Default limits
                    <ChangedBadge
                        show={dirty.includes('whatsapp_onboarding_cap')}
                    />
                </span>
            }
            className="gap-4"
        >
            <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-col gap-1">
                        <span className="text-label text-primary">
                            {cap?.label ?? 'WhatsApp onboarding cap'}
                        </span>
                        <span className="max-w-sm text-caption text-secondary">
                            {cap?.hint}
                        </span>
                    </div>
                    {disabled ? (
                        <span className="text-h4 text-primary tabular">
                            {num(Number(value))} / 7 days
                        </span>
                    ) : (
                        <SegmentedControl
                            label="WhatsApp onboarding cap"
                            value={value}
                            onValueChange={(v) =>
                                form.setData('whatsapp_onboarding_cap', v)
                            }
                            options={[
                                { value: '10', label: '10 / 7 days' },
                                { value: '200', label: '200 / 7 days' },
                            ]}
                        />
                    )}
                </div>
                {form.errors.whatsapp_onboarding_cap ? (
                    <p className="text-caption text-danger-text" role="alert">
                        {form.errors.whatsapp_onboarding_cap}
                    </p>
                ) : null}
                <SourceLine setting={cap} />
            </div>
        </Panel>
    );
}

/* ---------------------------------------------------------------- History */

function HistorySheet({
    open,
    onOpenChange,
    history,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    history: Change[];
}) {
    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            <SheetContent width="md" lang="en">
                <SheetHeader>
                    <SheetTitle>Change history</SheetTitle>
                    <SheetDescription className="text-caption text-secondary">
                        Last 50 changes, newest first. Each one is also in the
                        audit log.
                    </SheetDescription>
                </SheetHeader>
                <SheetBody className="flex flex-col gap-3 overflow-y-auto">
                    {history.length === 0 ? (
                        <EmptyState
                            icon={<History />}
                            title="No changes yet"
                            description="Every value is still the code default. Saved changes appear here with who, when and why."
                        />
                    ) : (
                        <ol className="flex flex-col gap-3">
                            {history.map((c) => (
                                <li
                                    key={c.id}
                                    className="flex flex-col gap-2 rounded-lg border border-default bg-surface p-4 shadow-xs"
                                >
                                    <div className="flex items-start justify-between gap-3">
                                        <span className="flex min-w-0 flex-col">
                                            <span className="text-label text-primary">
                                                {c.label}
                                            </span>
                                            <span className="font-mono-id text-caption text-tertiary">
                                                {c.key}
                                            </span>
                                        </span>
                                        <span className="shrink-0 text-end text-caption text-secondary">
                                            {date(c.created_at)}
                                            <br />
                                            {time(c.created_at)}
                                        </span>
                                    </div>
                                    <ul className="flex flex-col gap-1">
                                        {c.changes.length === 0 ? (
                                            <li className="text-caption text-tertiary">
                                                Rows reordered
                                            </li>
                                        ) : (
                                            c.changes
                                                .slice(0, 6)
                                                .map((line) => (
                                                    <li
                                                        key={line}
                                                        className="font-mono-id text-caption text-primary"
                                                    >
                                                        {line}
                                                    </li>
                                                ))
                                        )}
                                        {c.changes.length > 6 ? (
                                            <li className="text-caption text-tertiary">
                                                +{num(c.changes.length - 6)}{' '}
                                                more
                                            </li>
                                        ) : null}
                                    </ul>
                                    <p className="rounded-md bg-subtle px-3 py-2 text-body-sm text-secondary">
                                        “{c.reason}”
                                    </p>
                                    <span className="text-caption text-tertiary">
                                        {c.actor
                                            ? `${c.actor.name} · ${c.actor.email}`
                                            : 'System'}
                                    </span>
                                </li>
                            ))}
                        </ol>
                    )}
                </SheetBody>
            </SheetContent>
        </Sheet>
    );
}
