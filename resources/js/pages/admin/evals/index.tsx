import { Head, Link } from '@inertiajs/react';
import {
    AlertCircle,
    CheckCircle2,
    ChevronRight,
    Clock,
    FlaskConical,
    Plus,
    Zap,
} from 'lucide-react';
import * as React from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Spinner } from '@/components/ui/spinner';
import {
    GateBadge,
    NewRunDialog,
    NewSetDialog,
    delta,
    deltaTone,
    rate,
    runLabel,
    usePollWhile,
} from '@/components/workspace/admin/evals';
import type {
    EvalRunItem,
    EvalSetRow,
    ProviderOption,
} from '@/components/workspace/admin/evals';
import { num, relative } from '@/components/workspace/admin/format';
import { Sparkline } from '@/components/workspace/admin/ui';
import { cn } from '@/lib/utils';
import { show as showSet } from '@/routes/admin/evals';
import { show as showRun } from '@/routes/admin/evals/runs';

type Props = {
    sets: EvalSetRow[];
    recent_runs: EvalRunItem[];
    providers: ProviderOption[];
    prompt_version: string;
    max_drop_pts: number;
    fx_bdt_per_usd: number;
};

/** The same version on every row → shown in the column header, like Figma "Prod (v37)". */
function commonVersion(versions: (string | undefined)[]): string | null {
    const unique = [...new Set(versions.filter(Boolean))];

    return unique.length === 1 ? (unique[0] ?? null) : null;
}

/**
 * Admin console · Eval sets & model runs (Figma 36:67967). Golden Bangla/Banglish conversations gate prompt and
 * model changes: "Prod" is the set's baseline run, "Candidate" its latest completed run.
 */
export default function AdminEvals(props: Props) {
    const { sets, recent_runs: recent, max_drop_pts: maxDrop } = props;
    const [creating, setCreating] = React.useState(false);
    const [running, setRunning] = React.useState(false);
    const failing = sets.filter((s) => s.gate === 'failed');
    const first = failing[0];
    const prodVersion = commonVersion(
        sets.map((s) => s.baseline?.prompt_version),
    );
    const candVersion = commonVersion(
        sets.map((s) => s.latest?.prompt_version),
    );
    const gateBySet = new Map(sets.map((s) => [s.id, s]));
    const active =
        sets.some((s) => s.active_runs > 0) ||
        recent.some((r) => r.status === 'queued' || r.status === 'running');

    usePollWhile(active, ['sets', 'recent_runs']);

    return (
        <>
            <Head title="Eval sets & model runs · Admin" />
            <PageHeader
                title="Eval sets & model runs"
                description={`Golden Bangla/Banglish conversations used to gate prompt and model changes. A release is blocked if any set drops more than ${num(maxDrop)} pts.`}
                actions={
                    <>
                        <Button
                            variant="secondary"
                            leadingIcon={<Plus />}
                            onClick={() => setCreating(true)}
                        >
                            New eval set
                        </Button>
                        <Button
                            leadingIcon={<Zap />}
                            onClick={() => setRunning(true)}
                            disabled={!sets.length}
                        >
                            Run all on candidate
                        </Button>
                    </>
                }
            />

            {first?.latest ? (
                <Alert
                    type="warning"
                    title={`Candidate prompt ${first.latest.prompt_version} fails “${first.name}” (${delta(first.delta)} pts)${failing.length > 1 ? ` and ${num(failing.length - 1)} more` : ''}`}
                    description={`Release gate is blocking deploy of ${runLabel(first.latest)} to production. Fix or override with Super Admin approval.`}
                    action={
                        <Link
                            href={showRun(first.latest.id).url}
                            className="text-label text-warning-text hover:underline"
                        >
                            View diff
                        </Link>
                    }
                />
            ) : null}

            {sets.length === 0 ? (
                <Card elevation="xs">
                    <EmptyState
                        icon={<FlaskConical />}
                        tone="brand"
                        title="No eval sets yet"
                        description="Create a set of golden customer conversations, or seed the starter set with php artisan db:seed --class=EvalSetSeeder."
                        actions={
                            <Button
                                leadingIcon={<Plus />}
                                onClick={() => setCreating(true)}
                            >
                                New eval set
                            </Button>
                        }
                    />
                </Card>
            ) : (
                <div className="flex flex-col gap-4 xl:flex-row xl:items-start">
                    <div className="min-w-0 overflow-x-auto rounded-lg border border-default bg-surface shadow-xs xl:w-190 xl:shrink-0">
                        <div
                            role="table"
                            aria-label="Eval sets"
                            className="min-w-176"
                        >
                            <div
                                role="row"
                                className="flex items-center gap-4 border-b border-subtle bg-subtle px-4 py-2 text-label-sm text-secondary"
                            >
                                <span
                                    role="columnheader"
                                    className="min-w-0 flex-1"
                                >
                                    Eval set
                                </span>
                                <span
                                    role="columnheader"
                                    className="w-22.5 truncate"
                                >
                                    {prodVersion
                                        ? `Prod (${prodVersion})`
                                        : 'Prod'}
                                </span>
                                <span
                                    role="columnheader"
                                    className="w-27.5 truncate"
                                >
                                    {candVersion
                                        ? `Candidate (${candVersion})`
                                        : 'Candidate'}
                                </span>
                                <span role="columnheader" className="w-15">
                                    Δ
                                </span>
                                <span role="columnheader" className="w-27.5">
                                    Trend
                                </span>
                                <span role="columnheader" className="w-27.5">
                                    Gate
                                </span>
                                <span className="w-4" aria-hidden />
                            </div>
                            {sets.map((s) => (
                                <Link
                                    key={s.id}
                                    role="row"
                                    href={showSet(s.id).url}
                                    className={cn(
                                        'flex items-center gap-4 border-b border-subtle px-4 py-3 outline-none last:border-b-0 hover:bg-hover focus-visible:shadow-focus',
                                        s.gate === 'failed' &&
                                            'bg-brand-subtle hover:bg-brand-subtle',
                                    )}
                                >
                                    <span
                                        role="cell"
                                        className="flex min-w-0 flex-1 flex-col gap-0.5"
                                    >
                                        <span className="truncate text-label text-primary">
                                            {s.name}
                                        </span>
                                        <span className="text-caption text-secondary">
                                            {`${num(s.cases_count)} case${s.cases_count === 1 ? '' : 's'}`}
                                        </span>
                                    </span>
                                    <span
                                        role="cell"
                                        className="w-22.5 text-body-sm text-secondary tabular"
                                        title={
                                            s.baseline
                                                ? runLabel(s.baseline)
                                                : undefined
                                        }
                                    >
                                        {rate(s.baseline?.pass_rate)}
                                    </span>
                                    <span
                                        role="cell"
                                        className="w-27.5 text-label text-primary tabular"
                                        title={
                                            s.latest
                                                ? runLabel(s.latest)
                                                : undefined
                                        }
                                    >
                                        {rate(s.latest?.pass_rate)}
                                    </span>
                                    <span
                                        role="cell"
                                        className={cn(
                                            'w-15 text-label tabular',
                                            deltaTone(s.delta),
                                        )}
                                    >
                                        {delta(s.delta)}
                                    </span>
                                    <span
                                        role="cell"
                                        className="flex w-27.5 items-center"
                                    >
                                        {s.trend.length > 1 ? (
                                            <Sparkline
                                                values={s.trend}
                                                tone={
                                                    (s.delta ?? 0) < 0 &&
                                                    s.gate === 'failed'
                                                        ? 'danger'
                                                        : 'success'
                                                }
                                                className="h-6"
                                            />
                                        ) : (
                                            <span className="text-caption text-tertiary">
                                                {s.trend.length ? '1 run' : '—'}
                                            </span>
                                        )}
                                    </span>
                                    <span role="cell" className="w-27.5">
                                        <GateBadge gate={s.gate} />
                                    </span>
                                    <ChevronRight
                                        className="size-4 shrink-0 text-secondary"
                                        aria-hidden
                                    />
                                </Link>
                            ))}
                        </div>
                    </div>

                    <Card elevation="xs" className="min-w-0 flex-1 gap-1 p-5">
                        <h2 className="text-title text-primary">
                            Recent model runs
                        </h2>
                        {recent.length ? (
                            recent.map((r) => {
                                const set = gateBySet.get(r.eval_set_id);
                                const gateFailed =
                                    set?.gate === 'failed' &&
                                    set.latest?.id === r.id;
                                const bad = gateFailed || r.status === 'failed';
                                const status =
                                    r.status === 'completed'
                                        ? gateFailed
                                            ? 'Failed gate'
                                            : `Passed ${rate(r.pass_rate)}`
                                        : r.status === 'failed'
                                          ? 'Run failed'
                                          : r.status === 'running'
                                            ? `Running ${num(r.completed_cases)}/${num(r.total_cases)}`
                                            : 'Queued';

                                return (
                                    <Link
                                        key={r.id}
                                        href={showRun(r.id).url}
                                        className="-mx-2 flex items-center gap-2.5 rounded-md px-2 py-2 outline-none hover:bg-hover focus-visible:shadow-focus"
                                    >
                                        {r.status === 'running' ? (
                                            <Spinner className="size-4 shrink-0 text-info" />
                                        ) : r.status === 'queued' ? (
                                            <Clock
                                                className="size-4 shrink-0 text-secondary"
                                                aria-hidden
                                            />
                                        ) : bad ? (
                                            <AlertCircle
                                                className="size-4 shrink-0 text-danger"
                                                aria-hidden
                                            />
                                        ) : (
                                            <CheckCircle2
                                                className="size-4 shrink-0 text-success"
                                                aria-hidden
                                            />
                                        )}
                                        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                                            <span className="truncate text-body-sm text-primary">
                                                {`${r.reference} · ${runLabel(r)}`}
                                            </span>
                                            <span className="truncate text-caption text-secondary">
                                                {`${status} · ${r.set_name ?? ''} · ${relative(r.finished_at ?? r.created_at)}`}
                                            </span>
                                        </span>
                                    </Link>
                                );
                            })
                        ) : (
                            <p className="py-2 text-body-sm text-secondary">
                                No runs yet. Start one with “Run all on
                                candidate”.
                            </p>
                        )}
                    </Card>
                </div>
            )}

            <NewSetDialog open={creating} onOpenChange={setCreating} />
            <NewRunDialog
                open={running}
                onOpenChange={setRunning}
                sets={sets}
                providers={props.providers}
                defaultSetIds={sets.map((s) => s.id)}
                promptVersion={props.prompt_version}
            />
        </>
    );
}
