import { Head, Link, router } from '@inertiajs/react';
import {
    Download,
    FileJson,
    Flag,
    FlaskConical,
    Upload,
    Zap,
} from 'lucide-react';
import * as React from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Progress } from '@/components/ui/progress';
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
import {
    GateBadge,
    ImportCasesDialog,
    LANGUAGE_NAMES,
    LanguageMix,
    NewRunDialog,
    RunStatusBadge,
    delta,
    latency,
    per100,
    providerName,
    rate,
    runLabel,
    score,
    usePollWhile,
} from '@/components/workspace/admin/evals';
import type {
    EvalCaseItem,
    EvalRunItem,
    EvalSetRow,
    ProviderOption,
} from '@/components/workspace/admin/evals';
import { num, relative, usd } from '@/components/workspace/admin/format';
import type { Paginated } from '@/components/workspace/admin/types';
import { PageLinks, Panel, StatCard } from '@/components/workspace/admin/ui';
import { cn } from '@/lib/utils';
import { exportMethod, index as evalsIndex } from '@/routes/admin/evals';
import {
    baseline as baselineRoute,
    show as showRun,
} from '@/routes/admin/evals/runs';

type Props = {
    set: EvalSetRow;
    cases: EvalCaseItem[];
    comparison: EvalRunItem[];
    runs: Paginated<EvalRunItem>;
    tab: 'runs' | 'cases';
    providers: ProviderOption[];
    prompt_version: string;
    max_drop_pts: number;
    fx_bdt_per_usd: number;
};

function ModelCell({ run }: { run: EvalRunItem }) {
    return (
        <span className="flex min-w-0 flex-col gap-0.5">
            <span className="truncate font-mono-id text-label text-primary">
                {run.model}
            </span>
            <span className="text-caption text-secondary">
                {`${providerName(run.provider)} · prompt ${run.prompt_version}`}
            </span>
        </span>
    );
}

function setBaseline(run: EvalRunItem) {
    router.post(baselineRoute(run.id).url, {}, { preserveScroll: true });
}

/** Admin console · one eval set: model comparison, run history and the golden cases. */
export default function AdminEvalSet(props: Props) {
    const { set, comparison, runs, cases, fx_bdt_per_usd: fx } = props;
    const [tab, setTab] = React.useState(props.tab);
    const [running, setRunning] = React.useState(false);
    const [importing, setImporting] = React.useState(false);
    const latest =
        comparison.find((r) => r.id === set.latest?.id) ?? comparison[0];
    const best = comparison[0];
    const active =
        set.active_runs > 0 ||
        runs.data.some((r) => r.status === 'queued' || r.status === 'running');

    usePollWhile(active, ['set', 'comparison', 'runs']);

    return (
        <>
            <Head title={`${set.name} · Eval sets · Admin`} />
            <PageHeader
                title={set.name}
                description={
                    set.description ||
                    'Golden conversations used to gate prompt and model changes.'
                }
                meta={
                    <div className="flex flex-wrap items-center gap-2">
                        <GateBadge gate={set.gate} />
                        <LanguageMix mix={set.language_mix} />
                    </div>
                }
                actions={
                    <>
                        <Button
                            variant="secondary"
                            leadingIcon={<Download />}
                            asChild
                        >
                            <a href={exportMethod(set.id).url} download>
                                Export JSON
                            </a>
                        </Button>
                        <Button
                            variant="secondary"
                            leadingIcon={<Upload />}
                            onClick={() => setImporting(true)}
                        >
                            Import cases
                        </Button>
                        <Button
                            leadingIcon={<Zap />}
                            onClick={() => setRunning(true)}
                            disabled={!set.cases_count}
                        >
                            New run
                        </Button>
                    </>
                }
            />

            {set.gate === 'failed' && set.latest ? (
                <Alert
                    type="warning"
                    title={`Candidate ${runLabel(set.latest)} drops ${delta(set.delta)} pts vs production`}
                    description={`More than the ${num(props.max_drop_pts)} pt release gate. Fix the prompt or model, or promote a run to baseline with Super Admin approval.`}
                    action={
                        <Link
                            href={showRun(set.latest.id).url}
                            className="text-label text-warning-text hover:underline"
                        >
                            View diff
                        </Link>
                    }
                />
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard
                    label="Cases"
                    value={num(set.cases_count)}
                    sub={
                        Object.keys(set.language_mix).length
                            ? Object.entries(set.language_mix)
                                  .map(
                                      ([l, p]) =>
                                          `${LANGUAGE_NAMES[l] ?? l} ${num(p)}%`,
                                  )
                                  .join(' · ')
                            : 'No cases yet'
                    }
                />
                <StatCard
                    label="Candidate pass rate"
                    value={rate(set.latest?.pass_rate)}
                    sub={
                        set.delta === null
                            ? 'No baseline yet'
                            : `${delta(set.delta)} pts vs production (${rate(set.baseline?.pass_rate)})`
                    }
                    subTone={
                        set.delta === null || set.delta === 0
                            ? 'neutral'
                            : set.delta < -props.max_drop_pts
                              ? 'danger'
                              : set.delta < 0
                                ? 'warning'
                                : 'success'
                    }
                    spark={set.trend.length > 1 ? set.trend : undefined}
                    sparkTone={set.gate === 'failed' ? 'danger' : 'success'}
                />
                <StatCard
                    label="Judge score"
                    value={score(latest?.judge_score)}
                    sub={
                        latest?.judge_provider
                            ? `out of 100 · judged by ${providerName(latest.judge_provider)}`
                            : 'Judge off for the latest run'
                    }
                />
                <StatCard
                    label="Cost per 100 replies"
                    value={per100(latest?.cost_per_100_usd_micros, fx)}
                    sub={
                        latest?.cost_per_100_usd_micros != null
                            ? `${usd(latest.cost_per_100_usd_micros)} · ${latest.model}`
                            : 'No completed run'
                    }
                />
            </div>

            <Panel
                title="Model comparison"
                description={`Latest completed run per model and prompt · cost in BDT at ৳${num(fx, 1)}/$`}
            >
                {comparison.length ? (
                    <TableContainer>
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Model</TableHead>
                                    <TableHead>Pass rate</TableHead>
                                    <TableHead align="end">Judge</TableHead>
                                    <TableHead align="end">
                                        Cost / 100 replies
                                    </TableHead>
                                    <TableHead align="end">
                                        Latency p50 / p95
                                    </TableHead>
                                    <TableHead>Finished</TableHead>
                                    <TableHead />
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {comparison.map((r) => (
                                    <TableRow
                                        key={r.id}
                                        className="cursor-pointer"
                                        onClick={() =>
                                            router.visit(showRun(r.id).url)
                                        }
                                    >
                                        <TableCell>
                                            <ModelCell run={r} />
                                        </TableCell>
                                        <TableCell className="w-56">
                                            <div className="flex items-center gap-3">
                                                <Progress
                                                    value={r.pass_rate ?? 0}
                                                    size="sm"
                                                    tone={
                                                        r.id === best?.id
                                                            ? 'success'
                                                            : 'brand'
                                                    }
                                                    className="w-24"
                                                />
                                                <span className="text-label text-primary tabular">
                                                    {rate(r.pass_rate)}
                                                </span>
                                            </div>
                                        </TableCell>
                                        <TableCell
                                            align="end"
                                            className="whitespace-nowrap tabular"
                                        >
                                            {score(r.judge_score)}
                                        </TableCell>
                                        <TableCell
                                            align="end"
                                            className="whitespace-nowrap tabular"
                                        >
                                            <span className="flex flex-col items-end">
                                                <span className="text-primary">
                                                    {per100(
                                                        r.cost_per_100_usd_micros,
                                                        fx,
                                                    )}
                                                </span>
                                                <span className="text-caption text-secondary">
                                                    {r.cost_per_100_usd_micros !=
                                                    null
                                                        ? usd(
                                                              r.cost_per_100_usd_micros,
                                                          )
                                                        : ''}
                                                </span>
                                            </span>
                                        </TableCell>
                                        <TableCell
                                            align="end"
                                            className="whitespace-nowrap text-secondary tabular"
                                        >
                                            {`${latency(r.latency_p50_ms)} / ${latency(r.latency_p95_ms)}`}
                                        </TableCell>
                                        <TableCell className="text-secondary">
                                            {relative(r.finished_at)}
                                        </TableCell>
                                        <TableCell align="end">
                                            <div className="flex justify-end gap-1.5">
                                                {r.id === best?.id &&
                                                comparison.length > 1 ? (
                                                    <Badge
                                                        tone="success"
                                                        size="sm"
                                                    >
                                                        Best
                                                    </Badge>
                                                ) : null}
                                                {r.is_baseline ? (
                                                    <Badge
                                                        tone="brand"
                                                        size="sm"
                                                        icon={<Flag />}
                                                    >
                                                        Production
                                                    </Badge>
                                                ) : null}
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </TableContainer>
                ) : (
                    <EmptyState
                        size="sm"
                        icon={<FlaskConical />}
                        title="No completed runs yet"
                        description="Run two or more models on this set to compare pass rate, judge score, cost and latency side by side."
                        actions={
                            <Button
                                size="sm"
                                leadingIcon={<Zap />}
                                onClick={() => setRunning(true)}
                                disabled={!set.cases_count}
                            >
                                New run
                            </Button>
                        }
                    />
                )}
            </Panel>

            <Tabs
                value={tab}
                onValueChange={(v) => {
                    setTab(v as Props['tab']);
                    const url = new URL(window.location.href);
                    url.searchParams.set('tab', v);
                    window.history.replaceState(window.history.state, '', url);
                }}
            >
                <TabsList>
                    <TabsTrigger value="runs" count={runs.meta.total}>
                        Runs
                    </TabsTrigger>
                    <TabsTrigger value="cases" count={cases.length}>
                        Cases
                    </TabsTrigger>
                </TabsList>

                <TabsContent value="runs">
                    <Panel>
                        {runs.data.length ? (
                            <>
                                <TableContainer>
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead>Run</TableHead>
                                                <TableHead>Model</TableHead>
                                                <TableHead>Status</TableHead>
                                                <TableHead align="end">
                                                    Pass
                                                </TableHead>
                                                <TableHead align="end">
                                                    Judge
                                                </TableHead>
                                                <TableHead align="end">
                                                    Cost / 100
                                                </TableHead>
                                                <TableHead align="end">
                                                    p50 / p95
                                                </TableHead>
                                                <TableHead>Started</TableHead>
                                                <TableHead />
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {runs.data.map((r) => (
                                                <TableRow key={r.id}>
                                                    <TableCell>
                                                        <Link
                                                            href={
                                                                showRun(r.id)
                                                                    .url
                                                            }
                                                            className="font-mono-id text-label text-link hover:underline"
                                                        >
                                                            {r.reference}
                                                        </Link>
                                                    </TableCell>
                                                    <TableCell>
                                                        <ModelCell run={r} />
                                                    </TableCell>
                                                    <TableCell>
                                                        <div className="flex flex-wrap items-center gap-1.5">
                                                            <RunStatusBadge
                                                                run={r}
                                                            />
                                                            {r.is_baseline ? (
                                                                <Badge
                                                                    tone="brand"
                                                                    size="sm"
                                                                    icon={
                                                                        <Flag />
                                                                    }
                                                                >
                                                                    Production
                                                                </Badge>
                                                            ) : null}
                                                        </div>
                                                    </TableCell>
                                                    <TableCell
                                                        align="end"
                                                        className="whitespace-nowrap tabular"
                                                    >
                                                        {r.pass_rate === null
                                                            ? '—'
                                                            : `${rate(r.pass_rate)} (${num(r.passed_cases)}/${num(r.completed_cases)})`}
                                                    </TableCell>
                                                    <TableCell
                                                        align="end"
                                                        className="whitespace-nowrap tabular"
                                                    >
                                                        {r.use_judge
                                                            ? score(
                                                                  r.judge_score,
                                                              )
                                                            : 'Off'}
                                                    </TableCell>
                                                    <TableCell
                                                        align="end"
                                                        className="whitespace-nowrap tabular"
                                                    >
                                                        {per100(
                                                            r.cost_per_100_usd_micros,
                                                            fx,
                                                        )}
                                                    </TableCell>
                                                    <TableCell
                                                        align="end"
                                                        className="whitespace-nowrap text-secondary tabular"
                                                    >
                                                        {`${latency(r.latency_p50_ms)} / ${latency(r.latency_p95_ms)}`}
                                                    </TableCell>
                                                    <TableCell className="text-secondary">
                                                        <span className="flex flex-col whitespace-nowrap">
                                                            <span>
                                                                {relative(
                                                                    r.started_at ??
                                                                        r.created_at,
                                                                )}
                                                            </span>
                                                            {r.created_by ? (
                                                                <span className="text-caption">
                                                                    {
                                                                        r.created_by
                                                                    }
                                                                </span>
                                                            ) : null}
                                                        </span>
                                                    </TableCell>
                                                    <TableCell align="end">
                                                        {r.status ===
                                                            'completed' &&
                                                        !r.is_baseline ? (
                                                            <Button
                                                                size="xs"
                                                                variant="ghost"
                                                                onClick={() =>
                                                                    setBaseline(
                                                                        r,
                                                                    )
                                                                }
                                                            >
                                                                Set as
                                                                production
                                                            </Button>
                                                        ) : null}
                                                    </TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </TableContainer>
                                <PageLinks
                                    page={runs}
                                    noun="runs"
                                    only={['runs']}
                                />
                            </>
                        ) : (
                            <EmptyState
                                size="sm"
                                icon={<Zap />}
                                title="No runs yet"
                                description="Start a run to score this set against one or more models."
                            />
                        )}
                    </Panel>
                </TabsContent>

                <TabsContent value="cases">
                    <Panel>
                        {cases.length ? (
                            <TableContainer>
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead className="w-10">
                                                #
                                            </TableHead>
                                            <TableHead>Case</TableHead>
                                            <TableHead>Language</TableHead>
                                            <TableHead>
                                                Expected behaviour
                                            </TableHead>
                                            <TableHead>Tags</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {cases.map((c, i) => {
                                            const lastCustomer = [...c.messages]
                                                .reverse()
                                                .find(
                                                    (m) =>
                                                        m.role === 'customer',
                                                );

                                            return (
                                                <TableRow
                                                    key={c.id}
                                                    className="align-top"
                                                >
                                                    <TableCell className="whitespace-nowrap text-secondary tabular">
                                                        {num(i + 1)}
                                                    </TableCell>
                                                    <TableCell className="max-w-md">
                                                        <span className="flex min-w-0 flex-col gap-1">
                                                            <span className="text-label text-primary">
                                                                {c.title}
                                                            </span>
                                                            <span className="line-clamp-2 text-body-sm text-secondary">
                                                                {c.messages
                                                                    .length > 1
                                                                    ? `(${num(c.messages.length)} turns) `
                                                                    : ''}
                                                                {
                                                                    lastCustomer?.text
                                                                }
                                                            </span>
                                                            {c.context.facts
                                                                .length ? (
                                                                <span className="text-caption text-tertiary">
                                                                    {`${num(c.context.facts.length)} fact${c.context.facts.length === 1 ? '' : 's'} given`}
                                                                </span>
                                                            ) : null}
                                                        </span>
                                                    </TableCell>
                                                    <TableCell>
                                                        <Badge
                                                            tone="neutral"
                                                            size="sm"
                                                        >
                                                            {LANGUAGE_NAMES[
                                                                c.language
                                                            ] ?? c.language}
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell className="max-w-sm">
                                                        <div className="flex flex-wrap gap-1">
                                                            {c.expected_language ? (
                                                                <Badge
                                                                    tone="info"
                                                                    size="sm"
                                                                >{`Reply in ${LANGUAGE_NAMES[c.expected_language] ?? c.expected_language}`}</Badge>
                                                            ) : null}
                                                            {c.should_handoff ===
                                                            true ? (
                                                                <Badge
                                                                    tone="warning"
                                                                    size="sm"
                                                                >
                                                                    Hand off
                                                                </Badge>
                                                            ) : c.should_handoff ===
                                                              false ? (
                                                                <Badge
                                                                    tone="neutral"
                                                                    size="sm"
                                                                >
                                                                    AI answers
                                                                </Badge>
                                                            ) : null}
                                                            {c.must_include.map(
                                                                (m) => (
                                                                    <Badge
                                                                        key={`i-${m}`}
                                                                        tone="success"
                                                                        size="sm"
                                                                        className="font-mono-id"
                                                                    >
                                                                        {`+ ${m}`}
                                                                    </Badge>
                                                                ),
                                                            )}
                                                            {c.must_not_include.map(
                                                                (m) => (
                                                                    <Badge
                                                                        key={`x-${m}`}
                                                                        tone="danger"
                                                                        size="sm"
                                                                        className="font-mono-id"
                                                                    >
                                                                        {`− ${m}`}
                                                                    </Badge>
                                                                ),
                                                            )}
                                                        </div>
                                                    </TableCell>
                                                    <TableCell>
                                                        <span
                                                            className={cn(
                                                                'text-caption text-secondary',
                                                            )}
                                                        >
                                                            {c.tags.join(
                                                                ', ',
                                                            ) || '—'}
                                                        </span>
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        })}
                                    </TableBody>
                                </Table>
                            </TableContainer>
                        ) : (
                            <EmptyState
                                size="sm"
                                icon={<FileJson />}
                                title="No cases in this set"
                                description="Import golden conversations as JSON: a title, the customer messages, the facts the AI may use and what the reply must (not) contain."
                                actions={
                                    <Button
                                        size="sm"
                                        leadingIcon={<Upload />}
                                        onClick={() => setImporting(true)}
                                    >
                                        Import cases
                                    </Button>
                                }
                            />
                        )}
                    </Panel>
                </TabsContent>
            </Tabs>

            <ImportCasesDialog
                open={importing}
                onOpenChange={setImporting}
                setId={set.id}
            />
            <NewRunDialog
                open={running}
                onOpenChange={setRunning}
                sets={[
                    {
                        id: set.id,
                        name: set.name,
                        cases_count: set.cases_count,
                    },
                ]}
                providers={props.providers}
                defaultSetIds={[set.id]}
                promptVersion={props.prompt_version}
            />
        </>
    );
}

AdminEvalSet.layout = (props: Props) => ({
    breadcrumbs: [
        { label: 'Eval sets', href: evalsIndex().url },
        { label: props.set.name },
    ],
});
