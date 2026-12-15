import { Head, router } from '@inertiajs/react';
import {
    Bot,
    CheckCircle2,
    CircleMinus,
    CircleX,
    Flag,
    Gavel,
    ListChecks,
    TrendingDown,
    User,
} from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Progress } from '@/components/ui/progress';
import { SegmentedControl } from '@/components/ui/segmented-control';
import {
    CHECK_NAMES,
    LANGUAGE_NAMES,
    RunStatusBadge,
    latency,
    per100,
    providerName,
    rate,
    score,
    usePollWhile,
} from '@/components/workspace/admin/evals';
import type {
    Check,
    EvalResultItem,
    EvalRunItem,
} from '@/components/workspace/admin/evals';
import {
    compact,
    num,
    relative,
    usd,
} from '@/components/workspace/admin/format';
import {
    Panel,
    ShareRow,
    StatCard,
    setFilter,
} from '@/components/workspace/admin/ui';
import { cn } from '@/lib/utils';
import { index as evalsIndex, show as showSet } from '@/routes/admin/evals';
import { baseline as baselineRoute } from '@/routes/admin/evals/runs';

type Props = {
    run: EvalRunItem;
    set: { id: string; name: string };
    results: EvalResultItem[];
    filter: 'all' | 'failed' | 'passed';
    pending_cases: number;
    baseline: EvalRunItem | null;
    baseline_passed: Record<string, boolean>;
    fx_bdt_per_usd: number;
};

function checkDetail(name: string, check: Check): string | null {
    const d = check.detail as Record<string, unknown> | null | undefined;

    if (!d || check.passed !== false) {
        return null;
    }

    if (name === 'must_include' && Array.isArray(d.missing)) {
        return `missing ${d.missing.map((m) => `“${m}”`).join(', ')}`;
    }

    if (name === 'must_not_include' && Array.isArray(d.found)) {
        return `contains ${d.found.map((m) => `“${m}”`).join(', ')}`;
    }

    if (name === 'language') {
        return `expected ${LANGUAGE_NAMES[String(d.expected)] ?? String(d.expected)}, got ${String(d.script)} script`;
    }

    if (name === 'handoff') {
        return d.expected
            ? 'should have handed off'
            : 'handed off without need';
    }

    return typeof d === 'string' ? d : null;
}

function CheckChip({ name, check }: { name: string; check: Check }) {
    if (check.passed === null) {
        return null;
    }

    const detail = checkDetail(name, check);

    return (
        <Badge
            tone={check.passed ? 'success' : 'danger'}
            size="sm"
            icon={check.passed ? <CheckCircle2 /> : <CircleX />}
            title={detail ?? undefined}
            className="max-w-full"
        >
            {`${CHECK_NAMES[name] ?? name}${detail ? `: ${detail}` : ''}`}
        </Badge>
    );
}

function Bubble({
    who,
    text,
    tone,
}: {
    who: 'customer' | 'ai';
    text: string;
    tone?: 'danger';
}) {
    return (
        <div className={cn('flex gap-2.5', who === 'ai' && 'flex-row-reverse')}>
            <span
                className={cn(
                    'flex size-7 shrink-0 items-center justify-center rounded-full [&_svg]:size-4',
                    who === 'ai'
                        ? 'bg-accent-subtle text-accent-text'
                        : 'bg-subtle text-secondary',
                )}
                aria-hidden
            >
                {who === 'ai' ? <Bot /> : <User />}
            </span>
            <p
                className={cn(
                    'max-w-[85%] rounded-lg px-3 py-2 text-body-sm whitespace-pre-wrap',
                    who === 'ai'
                        ? tone === 'danger'
                            ? 'bg-danger-subtle text-primary'
                            : 'bg-brand-subtle text-primary'
                        : 'bg-subtle text-primary',
                )}
            >
                {text}
            </p>
        </div>
    );
}

function ResultCard({
    result: r,
    regressed,
    fx,
}: {
    result: EvalResultItem;
    regressed: boolean;
    fx: number;
}) {
    const c = r.case;

    return (
        <Card elevation="xs" className="gap-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-1">
                    <h3 className="text-title text-primary">
                        {c?.title ?? 'Deleted case'}
                    </h3>
                    <span className="text-caption text-secondary">
                        {[
                            c
                                ? (LANGUAGE_NAMES[c.language] ?? c.language)
                                : null,
                            c?.tags.length ? c.tags.join(', ') : null,
                        ]
                            .filter(Boolean)
                            .join(' · ')}
                    </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                    {regressed ? (
                        <Badge tone="warning" size="sm" icon={<TrendingDown />}>
                            Regression vs production
                        </Badge>
                    ) : null}
                    {r.passed ? (
                        <Badge tone="success" size="sm" dot>
                            Pass
                        </Badge>
                    ) : (
                        <Badge tone="danger" size="sm" dot>
                            Fail
                        </Badge>
                    )}
                </div>
            </div>

            <div className="flex flex-col gap-2">
                {c?.messages.map((m, i) => (
                    <Bubble
                        key={i}
                        who={m.role === 'customer' ? 'customer' : 'ai'}
                        text={m.text}
                    />
                ))}
                {r.error ? (
                    <Alert
                        type="error"
                        title="The model call failed"
                        description={r.error}
                    />
                ) : (
                    <Bubble
                        who="ai"
                        text={r.output || '(empty reply)'}
                        tone={r.passed ? undefined : 'danger'}
                    />
                )}
            </div>

            {c?.context.facts.length ? (
                <details className="group rounded-md bg-subtle px-3 py-2">
                    <summary className="cursor-pointer text-label-sm text-secondary">
                        {`Shop data given (${num(c.context.facts.length + c.context.knowledge.length)})`}
                    </summary>
                    <ul className="mt-2 flex list-disc flex-col gap-1 ps-5 text-body-sm text-secondary">
                        {[...c.context.facts, ...c.context.knowledge].map(
                            (f, i) => (
                                <li key={i}>{f}</li>
                            ),
                        )}
                    </ul>
                </details>
            ) : null}

            <div className="flex flex-wrap items-center gap-1.5">
                {Object.entries(r.checks).map(([name, check]) => (
                    <CheckChip key={name} name={name} check={check} />
                ))}
                {r.needs_human !== null ? (
                    <Badge tone="neutral" size="sm">
                        {r.needs_human ? 'Model handed off' : 'Model answered'}
                    </Badge>
                ) : null}
            </div>

            {r.judge_score !== null || r.judge_notes ? (
                <div className="flex gap-3 rounded-md bg-accent-subtle px-3 py-2.5">
                    <Gavel
                        className="mt-0.5 size-4 shrink-0 text-accent-text"
                        aria-hidden
                    />
                    <div className="flex min-w-0 flex-col gap-1">
                        <span className="text-label text-primary">
                            {r.judge_score !== null
                                ? `Judge ${score(r.judge_score)}/100`
                                : 'Judge'}
                            {r.judge_scores ? (
                                <span className="ms-2 text-caption text-secondary">
                                    {Object.entries(r.judge_scores)
                                        .map(([k, v]) => `${k} ${v}/5`)
                                        .join(' · ')}
                                </span>
                            ) : null}
                        </span>
                        {r.judge_notes ? (
                            <p className="text-body-sm text-secondary">
                                {r.judge_notes}
                            </p>
                        ) : null}
                    </div>
                </div>
            ) : null}

            <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-subtle pt-3 text-caption text-secondary tabular">
                <span>{`Latency ${latency(r.latency_ms)}`}</span>
                <span>{`${compact(r.input_tokens)} in · ${compact(r.output_tokens)} out tokens`}</span>
                <span>{`Cost ${usd(r.cost_usd_micros)} · ${per100(r.cost_usd_micros, fx)}`}</span>
                {r.detected_language ? (
                    <span>{`Detected ${LANGUAGE_NAMES[r.detected_language] ?? r.detected_language}`}</span>
                ) : null}
            </div>
        </Card>
    );
}

/** Admin console · one eval run: aggregate scores, check breakdown and per-case results (with regressions). */
export default function AdminEvalRun(props: Props) {
    const {
        run,
        results,
        baseline,
        baseline_passed: basePassed,
        fx_bdt_per_usd: fx,
    } = props;
    const active = run.status === 'queued' || run.status === 'running';
    const progress = run.total_cases
        ? (run.completed_cases / run.total_cases) * 100
        : 0;
    const regressions = results.filter(
        (r) => !r.passed && basePassed[r.eval_case_id] === true,
    ).length;
    const totalCost = run.cost_usd_micros + run.judge_cost_usd_micros;

    usePollWhile(active, ['run', 'results', 'pending_cases']);

    return (
        <>
            <Head title={`${run.reference} · Eval run · Admin`} />
            <PageHeader
                title={`${run.reference} · ${providerName(run.provider)} ${run.model}`}
                description={`${props.set.name} · prompt ${run.prompt_version} · judge ${run.use_judge && run.judge_provider ? `${providerName(run.judge_provider)} ${run.judge_model}` : 'off'} · started ${relative(run.started_at ?? run.created_at)}${run.created_by ? ` by ${run.created_by}` : ''}`}
                meta={
                    <div className="flex flex-wrap items-center gap-2">
                        <RunStatusBadge run={run} />
                        {run.is_baseline ? (
                            <Badge tone="brand" size="sm" icon={<Flag />}>
                                Production baseline
                            </Badge>
                        ) : null}
                    </div>
                }
                actions={
                    run.status === 'completed' && !run.is_baseline ? (
                        <Button
                            variant="secondary"
                            leadingIcon={<Flag />}
                            onClick={() =>
                                router.post(
                                    baselineRoute(run.id).url,
                                    {},
                                    { preserveScroll: true },
                                )
                            }
                        >
                            Set as production baseline
                        </Button>
                    ) : null
                }
            />

            {active ? (
                <Card elevation="xs" className="gap-2">
                    <Progress
                        value={progress}
                        label={
                            run.status === 'queued'
                                ? 'Waiting for a worker on the ai queue…'
                                : 'Running cases'
                        }
                        valueLabel={`${num(run.completed_cases)} / ${num(run.total_cases)}`}
                    />
                </Card>
            ) : null}
            {run.status === 'failed' && run.error ? (
                <Alert
                    type="error"
                    title="This run stopped early"
                    description={run.error}
                />
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard
                    label="Pass rate"
                    value={rate(run.pass_rate)}
                    sub={
                        baseline?.pass_rate != null && run.pass_rate !== null
                            ? `${num(run.passed_cases)}/${num(run.completed_cases)} cases · ${run.pass_rate - baseline.pass_rate >= 0 ? '+' : '−'}${Math.abs(run.pass_rate - baseline.pass_rate).toFixed(1)} pts vs production`
                            : `${num(run.passed_cases)}/${num(run.completed_cases)} cases`
                    }
                    subTone={
                        baseline?.pass_rate != null &&
                        run.pass_rate !== null &&
                        run.pass_rate < baseline.pass_rate
                            ? 'danger'
                            : 'neutral'
                    }
                />
                <StatCard
                    label="Judge score"
                    value={run.use_judge ? score(run.judge_score) : 'Off'}
                    sub={
                        run.use_judge
                            ? `out of 100 · ${providerName(run.judge_provider)}`
                            : 'Rule checks only'
                    }
                />
                <StatCard
                    label="Cost per 100 replies"
                    value={per100(run.cost_per_100_usd_micros, fx)}
                    sub={`Run total ${usd(totalCost)}${run.judge_cost_usd_micros ? ` incl. judge ${usd(run.judge_cost_usd_micros)}` : ''}`}
                />
                <StatCard
                    label="Latency p50 / p95"
                    value={`${latency(run.latency_p50_ms)} / ${latency(run.latency_p95_ms)}`}
                    sub={`${compact(run.input_tokens)} in · ${compact(run.output_tokens)} out tokens`}
                />
            </div>

            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_364px]">
                <div className="flex min-w-0 flex-col gap-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <h2 className="text-h4 text-primary">
                            {`Results${regressions ? ` · ${num(regressions)} regression${regressions === 1 ? '' : 's'}` : ''}`}
                        </h2>
                        <SegmentedControl
                            label="Show"
                            size="sm"
                            value={props.filter}
                            onValueChange={(v) =>
                                setFilter('result', v === 'all' ? null : v)
                            }
                            options={[
                                { value: 'all', label: 'All' },
                                { value: 'failed', label: 'Failed' },
                                { value: 'passed', label: 'Passed' },
                            ]}
                        />
                    </div>
                    {results.length ? (
                        results.map((r) => (
                            <ResultCard
                                key={r.id}
                                result={r}
                                regressed={
                                    !r.passed &&
                                    basePassed[r.eval_case_id] === true
                                }
                                fx={fx}
                            />
                        ))
                    ) : (
                        <Card elevation="xs">
                            <EmptyState
                                size="sm"
                                icon={active ? <ListChecks /> : <CircleMinus />}
                                title={
                                    active
                                        ? 'Results appear as cases finish'
                                        : props.filter === 'failed'
                                          ? 'No failed cases'
                                          : 'No results'
                                }
                                description={
                                    active
                                        ? `${num(props.pending_cases)} case${props.pending_cases === 1 ? '' : 's'} to go.`
                                        : undefined
                                }
                                tone={
                                    props.filter === 'failed' && !active
                                        ? 'success'
                                        : 'neutral'
                                }
                            />
                        </Card>
                    )}
                </div>

                <div className="flex min-w-0 flex-col gap-4">
                    <Panel
                        title="Checks"
                        description="Share of applicable cases that passed each rule"
                    >
                        {Object.entries(run.scores).filter(
                            ([, v]) => v !== null && v !== undefined,
                        ).length ? (
                            Object.entries(run.scores)
                                .filter(
                                    ([, v]) => v !== null && v !== undefined,
                                )
                                .map(([k, v]) => (
                                    <ShareRow
                                        key={k}
                                        label={CHECK_NAMES[k] ?? k}
                                        value={rate(v)}
                                        share={v ?? 0}
                                    />
                                ))
                        ) : (
                            <p className="text-body-sm text-secondary">
                                No checks scored yet.
                            </p>
                        )}
                    </Panel>
                    {baseline ? (
                        <Panel
                            title="Production baseline"
                            description="The run the release gate compares against"
                        >
                            <div className="flex flex-col gap-1">
                                <span className="font-mono-id text-label text-primary">
                                    {baseline.model}
                                </span>
                                <span className="text-caption text-secondary">
                                    {`${baseline.reference} · ${providerName(baseline.provider)} · prompt ${baseline.prompt_version}`}
                                </span>
                                <span className="text-body-sm text-primary tabular">
                                    {`Pass ${rate(baseline.pass_rate)} · judge ${score(baseline.judge_score)}`}
                                </span>
                            </div>
                        </Panel>
                    ) : null}
                </div>
            </div>
        </>
    );
}

AdminEvalRun.layout = (props: Props) => ({
    breadcrumbs: [
        { label: 'Eval sets', href: evalsIndex().url },
        { label: props.set.name, href: showSet(props.set.id).url },
        { label: props.run.reference },
    ],
});
