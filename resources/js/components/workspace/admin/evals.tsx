/**
 * Admin console · Eval sets & model runs (Figma 36:67967): shared types, gate/status chips, formatting and the
 * "New run", "New eval set" and "Import cases" dialogs. English-only, Latin digits.
 */
import { router, useForm } from '@inertiajs/react';
import { FileJson, Zap } from 'lucide-react';
import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Dialog,
    DialogBody,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { FileDropzone } from '@/components/ui/file-dropzone';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { importMethod, store as storeSet } from '@/routes/admin/evals';
import { store as storeRuns } from '@/routes/admin/evals/runs';
import { PROVIDER_NAMES, bdtFromUsd, num } from './format';

/* --------------------------------------------------------------------- types */

export type Gate = 'failed' | 'pass' | 'no_baseline' | 'no_runs' | 'running';
export type RunStatus = 'queued' | 'running' | 'completed' | 'failed';

export type RunSummary = {
    id: string;
    reference: string;
    provider: string;
    model: string;
    prompt_version: string;
    pass_rate: number | null;
    judge_score: number | null;
    is_baseline: boolean;
    finished_at: string | null;
};

export type EvalSetRow = {
    id: string;
    name: string;
    slug: string;
    description: string;
    cases_count: number;
    language_mix: Record<string, number>;
    latest: RunSummary | null;
    baseline: RunSummary | null;
    delta: number | null;
    gate: Gate;
    active_runs: number;
    trend: number[];
};

export type EvalRunItem = {
    id: string;
    reference: string;
    eval_set_id: string;
    set_name?: string | null;
    batch_id: string | null;
    provider: string;
    model: string;
    prompt_version: string;
    status: RunStatus;
    use_judge: boolean;
    judge_provider: string | null;
    judge_model: string | null;
    is_baseline: boolean;
    total_cases: number;
    completed_cases: number;
    passed_cases: number;
    pass_rate: number | null;
    judge_score: number | null;
    scores: Partial<
        Record<
            'language' | 'must_include' | 'must_not_include' | 'handoff',
            number | null
        >
    >;
    cost_usd_micros: number;
    judge_cost_usd_micros: number;
    cost_per_100_usd_micros: number | null;
    input_tokens: number;
    output_tokens: number;
    latency_p50_ms: number | null;
    latency_p95_ms: number | null;
    error: string | null;
    created_by?: string | null;
    started_at: string | null;
    finished_at: string | null;
    created_at: string;
};

export type EvalCaseItem = {
    id: string;
    title: string;
    language: string;
    messages: { role: 'customer' | 'assistant'; text: string }[];
    context: { shop: string | null; facts: string[]; knowledge: string[] };
    must_include: string[];
    must_not_include: string[];
    expected_language: string | null;
    should_handoff: boolean | null;
    tags: string[];
    position: number;
};

export type Check = { passed: boolean | null; detail?: unknown };

export type EvalResultItem = {
    id: string;
    case: EvalCaseItem | null;
    eval_case_id: string;
    output: string;
    needs_human: boolean | null;
    detected_language: string | null;
    passed: boolean;
    checks: Record<string, Check>;
    judge_score: number | null;
    judge_scores: Record<string, number> | null;
    judge_notes: string | null;
    input_tokens: number;
    output_tokens: number;
    cost_usd_micros: number;
    judge_cost_usd_micros: number;
    latency_ms: number | null;
    error: string | null;
};

export type ProviderOption = {
    provider: string;
    configured: boolean;
    models: Record<'small' | 'standard' | 'pro', string>;
};

/* ---------------------------------------------------------------- formatting */

export const LANGUAGE_NAMES: Record<string, string> = {
    bn: 'Bangla',
    banglish: 'Banglish',
    en: 'English',
    mixed: 'Mixed',
};

export const CHECK_NAMES: Record<string, string> = {
    language: 'Language',
    must_include: 'Must include',
    must_not_include: 'Must not include',
    handoff: 'Hand-off',
    model: 'Model call',
};

export const providerName = (p: string | null | undefined) =>
    p ? (PROVIDER_NAMES[p] ?? p) : '—';

/** "94.6%" or "—". */
export const rate = (v: number | null | undefined) =>
    v === null || v === undefined ? '—' : `${v.toFixed(1)}%`;

export const score = (v: number | null | undefined) =>
    v === null || v === undefined ? '—' : v.toFixed(1);

/** Signed points with a real minus sign: "−3.4", "+0.7", "0.0". */
export function delta(v: number | null | undefined): string {
    if (v === null || v === undefined) {
        return '—';
    }

    const abs = Math.abs(v).toFixed(1);

    return v > 0 ? `+${abs}` : v < 0 ? `−${abs}` : abs;
}

export const deltaTone = (v: number | null | undefined) =>
    v === null || v === undefined || v === 0
        ? 'text-secondary'
        : v < 0
          ? 'text-danger-text'
          : 'text-success-text';

export const latency = (ms: number | null | undefined) =>
    ms === null || ms === undefined
        ? '—'
        : ms >= 1000
          ? `${num(ms / 1000, 1)} s`
          : `${num(ms)} ms`;

export const per100 = (micros: number | null | undefined, fx: number) =>
    micros === null || micros === undefined ? '—' : bdtFromUsd(micros, fx);

/** "prompt pb-1a2b3c4 · gpt-6-luna" */
export const runLabel = (r: { prompt_version: string; model: string }) =>
    `prompt ${r.prompt_version} · ${r.model}`;

/** Reloads the given props every 5 s while runs are queued/running, so results fill in live. */
export function usePollWhile(active: boolean, only: string[]) {
    const key = only.join(',');

    React.useEffect(() => {
        if (!active) {
            return;
        }

        const id = window.setInterval(
            () => router.reload({ only: key.split(',') }),
            5000,
        );

        return () => window.clearInterval(id);
    }, [active, key]);
}

/* --------------------------------------------------------------------- chips */

export function GateBadge({ gate }: { gate: Gate }) {
    switch (gate) {
        case 'failed':
            return (
                <Badge tone="danger" size="sm" dot>
                    Gate failed
                </Badge>
            );
        case 'pass':
            return (
                <Badge tone="success" size="sm" dot>
                    Pass
                </Badge>
            );
        case 'running':
            return (
                <Badge tone="info" size="sm" dot pulse>
                    Running
                </Badge>
            );
        case 'no_baseline':
            return (
                <Badge tone="neutral" size="sm" dot>
                    No baseline
                </Badge>
            );
        default:
            return (
                <Badge tone="neutral" size="sm">
                    No runs yet
                </Badge>
            );
    }
}

export function RunStatusBadge({ run }: { run: EvalRunItem }) {
    switch (run.status) {
        case 'completed':
            return (
                <Badge tone="success" size="sm" dot>
                    Completed
                </Badge>
            );
        case 'failed':
            return (
                <Badge tone="danger" size="sm" dot>
                    Failed
                </Badge>
            );
        case 'running':
            return (
                <Badge tone="info" size="sm" dot pulse>
                    {`Running ${num(run.completed_cases)}/${num(run.total_cases)}`}
                </Badge>
            );
        default:
            return (
                <Badge tone="neutral" size="sm" dot>
                    Queued
                </Badge>
            );
    }
}

export function LanguageMix({
    mix,
    className,
}: {
    mix: Record<string, number>;
    className?: string;
}) {
    const entries = Object.entries(mix);

    if (!entries.length) {
        return null;
    }

    return (
        <span className={cn('text-caption text-secondary', className)}>
            {entries
                .map(([l, p]) => `${LANGUAGE_NAMES[l] ?? l} ${num(p)}%`)
                .join(' · ')}
        </span>
    );
}

/** Reads a dropped JSON file and reports how many cases it holds (client-side preview only). */
function useJsonFile() {
    const [file, setFile] = React.useState<{
        name: string;
        text: string;
        cases: number | null;
    } | null>(null);

    const read = (files: File[]) => {
        const f = files[0];

        if (!f) {
            return;
        }

        void f.text().then((text) => {
            let cases: number | null = null;

            try {
                const data = JSON.parse(text);
                cases = Array.isArray(data)
                    ? data.length
                    : Array.isArray(data?.cases)
                      ? data.cases.length
                      : null;
            } catch {
                cases = null;
            }

            setFile({ name: f.name, text, cases });
        });
    };

    return { file, read, clear: () => setFile(null) };
}

function JsonDrop({
    file,
    onFiles,
    error,
}: {
    file: ReturnType<typeof useJsonFile>['file'];
    onFiles: (files: File[]) => void;
    error?: string;
}) {
    return (
        <Field label="Cases (JSON)" error={error}>
            <FileDropzone
                accept="application/json,.json"
                onFiles={onFiles}
                title={file ? file.name : 'Drop a .json file or browse'}
                hint={
                    file
                        ? file.cases === null
                            ? 'This file is not valid eval JSON.'
                            : `${num(file.cases)} case${file.cases === 1 ? '' : 's'} found`
                        : 'A list of cases, or a file exported from another set'
                }
            />
        </Field>
    );
}

/* ------------------------------------------------------------------- dialogs */

export function NewRunDialog({
    open,
    onOpenChange,
    sets,
    providers,
    defaultSetIds,
    promptVersion,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    sets: { id: string; name: string; cases_count: number }[];
    providers: ProviderOption[];
    defaultSetIds: string[];
    promptVersion: string;
}) {
    const configured = providers.filter((p) => p.configured);
    const initialModels = Object.fromEntries(
        providers.map((p) => [p.provider, p.models.standard]),
    );
    const [models, setModels] =
        React.useState<Record<string, string>>(initialModels);
    const [chosen, setChosen] = React.useState<string[]>(
        configured.slice(0, 2).map((p) => p.provider),
    );

    const form = useForm<{
        set_ids: string[];
        targets: { provider: string; model: string }[];
        judge: boolean;
        reason: string;
    }>({
        set_ids: defaultSetIds,
        targets: [],
        judge: true,
        reason: '',
    });

    React.useEffect(() => {
        if (open) {
            form.setData('set_ids', defaultSetIds);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, defaultSetIds.join(',')]);

    const selectedSets = sets.filter((s) => form.data.set_ids.includes(s.id));
    const caseTotal = selectedSets.reduce((n, s) => n + s.cases_count, 0);
    const runs = selectedSets.length * chosen.length;
    const toggle = (list: string[], id: string, on: boolean) =>
        on ? [...new Set([...list, id])] : list.filter((x) => x !== id);

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent size="md" lang="en">
                <form
                    className="flex min-h-0 flex-col"
                    onSubmit={(e) => {
                        e.preventDefault();
                        form.transform((d) => ({
                            ...d,
                            targets: chosen.map((p) => ({
                                provider: p,
                                model: models[p],
                            })),
                        }));
                        form.submit(storeRuns(), {
                            preserveScroll: true,
                            onSuccess: () => onOpenChange(false),
                        });
                    }}
                >
                    <DialogHeader>
                        <DialogTitle>New model run</DialogTitle>
                        <DialogDescription className="text-body-sm">
                            {`Each model answers every case with the production prompt (${promptVersion}), pinned to that provider. Runs spend real LLM credit.`}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogBody className="flex flex-col gap-5">
                        {sets.length > 1 ? (
                            <fieldset className="flex flex-col gap-2">
                                <legend className="mb-2 text-label text-primary">
                                    Eval sets
                                </legend>
                                {sets.map((s) => (
                                    <Checkbox
                                        key={s.id}
                                        checked={form.data.set_ids.includes(
                                            s.id,
                                        )}
                                        onCheckedChange={(v) =>
                                            form.setData(
                                                'set_ids',
                                                toggle(
                                                    form.data.set_ids,
                                                    s.id,
                                                    v === true,
                                                ),
                                            )
                                        }
                                        label={s.name}
                                        description={`${num(s.cases_count)} cases`}
                                    />
                                ))}
                                {form.errors.set_ids ? (
                                    <p className="text-caption text-danger-text">
                                        {form.errors.set_ids}
                                    </p>
                                ) : null}
                            </fieldset>
                        ) : null}

                        <fieldset className="flex flex-col gap-3">
                            <legend className="mb-2 text-label text-primary">
                                Providers and models
                            </legend>
                            {providers.map((p) => (
                                <div
                                    key={p.provider}
                                    className="flex flex-col gap-2 rounded-md border border-default px-3 py-3 sm:flex-row sm:items-center sm:justify-between"
                                >
                                    <Checkbox
                                        checked={chosen.includes(p.provider)}
                                        disabled={!p.configured}
                                        onCheckedChange={(v) =>
                                            setChosen(
                                                toggle(
                                                    chosen,
                                                    p.provider,
                                                    v === true,
                                                ),
                                            )
                                        }
                                        label={providerName(p.provider)}
                                        description={
                                            p.configured
                                                ? undefined
                                                : 'No API key configured'
                                        }
                                    />
                                    <Select
                                        value={models[p.provider]}
                                        onValueChange={(v) =>
                                            setModels({
                                                ...models,
                                                [p.provider]: v,
                                            })
                                        }
                                        disabled={!p.configured}
                                    >
                                        <SelectTrigger
                                            size="sm"
                                            className="w-full font-mono-id sm:w-60"
                                            aria-label={`${providerName(p.provider)} model`}
                                        >
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {[
                                                ...new Set(
                                                    Object.values(p.models),
                                                ),
                                            ].map((m) => (
                                                <SelectItem
                                                    key={m}
                                                    value={m}
                                                    className="font-mono-id"
                                                >
                                                    {m}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            ))}
                            {form.errors.targets ? (
                                <p className="text-caption text-danger-text">
                                    {form.errors.targets}
                                </p>
                            ) : null}
                        </fieldset>

                        <Switch
                            checked={form.data.judge}
                            onCheckedChange={(v) => form.setData('judge', v)}
                            tone="ai"
                            label="LLM judge"
                            description="A different provider grades facts, language, tone and hand-off (1–5). Rule checks always run."
                        />

                        <Field
                            label="Note (optional)"
                            error={form.errors.reason}
                        >
                            <Input
                                value={form.data.reason}
                                onChange={(e) =>
                                    form.setData('reason', e.target.value)
                                }
                                placeholder="e.g. January default-model eval with pilot data"
                            />
                        </Field>
                    </DialogBody>
                    <DialogFooter className="sm:justify-between">
                        <span className="text-caption text-secondary tabular">
                            {runs
                                ? `${num(runs)} run${runs === 1 ? '' : 's'} · ${num(caseTotal * chosen.length)} replies${form.data.judge ? ' + judge' : ''}`
                                : configured.length
                                  ? 'Choose a set and at least one model'
                                  : 'No AI provider has an API key on this server'}
                        </span>
                        <div className="flex gap-2">
                            <Button
                                type="button"
                                variant="secondary"
                                onClick={() => onOpenChange(false)}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                leadingIcon={<Zap />}
                                loading={form.processing}
                                disabled={!runs}
                            >
                                Start run{runs === 1 ? '' : 's'}
                            </Button>
                        </div>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

export function NewSetDialog({
    open,
    onOpenChange,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
}) {
    const json = useJsonFile();
    const form = useForm({ name: '', description: '', payload: '' });
    const caseErrors = Object.entries(form.errors).filter(([k]) =>
        k.startsWith('cases'),
    );

    return (
        <Dialog
            open={open}
            onOpenChange={(o) => {
                if (!o) {
                    form.reset();
                    form.clearErrors();
                    json.clear();
                }

                onOpenChange(o);
            }}
        >
            <DialogContent size="md" lang="en">
                <form
                    className="flex min-h-0 flex-col"
                    onSubmit={(e) => {
                        e.preventDefault();
                        form.transform((d) => ({
                            ...d,
                            payload: json.file?.text ?? '',
                        }));
                        form.submit(storeSet(), {
                            onSuccess: () => onOpenChange(false),
                        });
                    }}
                >
                    <DialogHeader>
                        <DialogTitle>New eval set</DialogTitle>
                        <DialogDescription className="text-body-sm">
                            Golden conversations with the behaviour you expect.
                            Add cases now from JSON or import them later.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogBody className="flex flex-col gap-4">
                        <Field label="Name" error={form.errors.name}>
                            <Input
                                value={form.data.name}
                                onChange={(e) =>
                                    form.setData('name', e.target.value)
                                }
                                placeholder="e.g. Price grounding"
                                required
                            />
                        </Field>
                        <Field
                            label="Description"
                            error={form.errors.description}
                        >
                            <Textarea
                                rows={2}
                                value={form.data.description}
                                onChange={(e) =>
                                    form.setData('description', e.target.value)
                                }
                            />
                        </Field>
                        <JsonDrop
                            file={json.file}
                            onFiles={json.read}
                            error={
                                form.errors.payload ??
                                (caseErrors[0]
                                    ? `${caseErrors[0][0]}: ${caseErrors[0][1]}`
                                    : undefined)
                            }
                        />
                    </DialogBody>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => onOpenChange(false)}
                        >
                            Cancel
                        </Button>
                        <Button type="submit" loading={form.processing}>
                            Create set
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

export function ImportCasesDialog({
    open,
    onOpenChange,
    setId,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    setId: string;
}) {
    const json = useJsonFile();
    const form = useForm({ payload: '', replace: false });
    const caseErrors = Object.entries(form.errors).filter(([k]) =>
        k.startsWith('cases'),
    );

    return (
        <Dialog
            open={open}
            onOpenChange={(o) => {
                if (!o) {
                    form.reset();
                    form.clearErrors();
                    json.clear();
                }

                onOpenChange(o);
            }}
        >
            <DialogContent size="md" lang="en">
                <form
                    className="flex min-h-0 flex-col"
                    onSubmit={(e) => {
                        e.preventDefault();
                        form.transform((d) => ({
                            ...d,
                            payload: json.file?.text ?? '',
                        }));
                        form.submit(importMethod(setId), {
                            preserveScroll: true,
                            onSuccess: () => onOpenChange(false),
                        });
                    }}
                >
                    <DialogHeader>
                        <DialogTitle>Import cases</DialogTitle>
                        <DialogDescription className="text-body-sm">
                            Same JSON shape as Export. Each case needs a title
                            and messages (or a single &quot;message&quot;).
                        </DialogDescription>
                    </DialogHeader>
                    <DialogBody className="flex flex-col gap-4">
                        <JsonDrop
                            file={json.file}
                            onFiles={json.read}
                            error={
                                form.errors.payload ??
                                (caseErrors[0]
                                    ? `${caseErrors[0][0]}: ${caseErrors[0][1]}`
                                    : undefined)
                            }
                        />
                        <Switch
                            checked={form.data.replace}
                            onCheckedChange={(v) => form.setData('replace', v)}
                            label="Replace existing cases"
                            description="Deletes the current cases and their per-case results in old runs. Run totals are kept."
                        />
                    </DialogBody>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => onOpenChange(false)}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            leadingIcon={<FileJson />}
                            loading={form.processing}
                            disabled={!json.file || json.file.cases === null}
                        >
                            Import
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
