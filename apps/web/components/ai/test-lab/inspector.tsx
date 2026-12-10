"use client";

import type { TestLabTurn } from "@ecom/contracts";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Cpu,
  Gauge,
  Hand,
  Languages,
  ShieldCheck,
  ShieldX,
  Timer,
  Wrench,
  XCircle,
} from "lucide-react";
import { useTranslations } from "next-intl";
import type * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { useFormat } from "@/hooks/use-format";
import { cn } from "@/lib/utils";

function Metric({ icon, label, value }: { icon: React.ReactNode; label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-line-subtle bg-subtle px-3 py-2.5">
      <span className="flex items-center gap-1.5 text-11 font-medium uppercase tracking-wide text-fg-tertiary [&_svg]:size-3.5">
        {icon}
        {label}
      </span>
      <span className="truncate text-sm font-semibold text-fg tabular">{value}</span>
    </div>
  );
}

function Section({ title, icon, children, aside }: { title: string; icon: React.ReactNode; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <h4 className="flex items-center gap-2 text-13 font-semibold text-fg [&_svg]:size-4 [&_svg]:text-fg-tertiary">
          {icon}
          {title}
        </h4>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** Diagnostics for one AI turn: model, latency, verifier, handoff, tool-call trace and sources. */
export function TurnInspector({ turn, index }: { turn: TestLabTurn | null; index: number | null }) {
  const t = useTranslations("testlab.inspector");
  const fmt = useFormat();
  const d = turn?.debug ?? null;

  if (!turn || !d) {
    return (
      <Card className="h-full">
        <EmptyState size="md" tone="ai" icon={<Cpu />} title={t("emptyTitle")} description={t("emptyDescription")} />
      </Card>
    );
  }

  return (
    <Card className="flex h-full flex-col overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-line bg-[linear-gradient(135deg,var(--brand-accent-subtle),transparent_70%)] px-5 py-4">
        <div className="flex flex-col gap-0.5">
          <h3 className="text-base font-semibold">{t("title")}</h3>
          <p className="text-13 text-fg-secondary">{index !== null ? t("replyN", { n: fmt.number(index) }) : null}</p>
        </div>
        <div className="flex flex-wrap justify-end gap-1.5">
          {d.verifier.passed ? (
            <Badge tone="success" icon={<ShieldCheck />}>
              {t("verifierPassed")}
            </Badge>
          ) : (
            <Badge tone="danger" icon={<ShieldX />}>
              {t("verifierFailed")}
            </Badge>
          )}
          {d.needsHuman ? (
            <Badge tone="warning" icon={<Hand />}>
              {t("handoff")}
            </Badge>
          ) : null}
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto p-5">
        <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
          <Metric icon={<Cpu />} label={t("model")} value={<span className="font-mono text-13">{d.model}</span>} />
          <Metric icon={<Timer />} label={t("latency")} value={t("ms", { n: fmt.number(d.latencyMs) })} />
          <Metric
            icon={<Gauge />}
            label={t("confidence")}
            value={d.confidence === null ? "—" : fmt.percent(Math.round(d.confidence * 100))}
          />
          <Metric icon={<Languages />} label={t("language")} value={d.detectedLanguage ? t(`languages.${d.detectedLanguage}`) : "—"} />
          <Metric icon={<ChevronRight />} label={t("tokensIn")} value={fmt.number(d.inputTokens)} />
          <Metric icon={<ChevronRight className="rotate-180" />} label={t("tokensOut")} value={fmt.number(d.outputTokens)} />
        </div>

        <Section title={t("verifierTitle")} icon={<ShieldCheck />}>
          {d.verifier.passed && d.verifier.issues.length === 0 ? (
            <p className="flex items-start gap-2 rounded-lg border border-success/20 bg-success-subtle px-3 py-2 text-13 text-success-text">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
              {t("verifierPassedHint")}
            </p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {d.verifier.issues.length === 0 ? (
                <li className="rounded-lg border border-danger/20 bg-danger-subtle px-3 py-2 text-13 text-danger-text">{t("verifierFailedHint")}</li>
              ) : (
                d.verifier.issues.map((issue, i) => (
                  <li
                    key={i}
                    className={cn(
                      "flex items-start gap-2 rounded-lg border px-3 py-2 text-13",
                      d.verifier.passed ? "border-warning/25 bg-warning-subtle text-warning-text" : "border-danger/20 bg-danger-subtle text-danger-text",
                    )}
                  >
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                    {issue}
                  </li>
                ))
              )}
            </ul>
          )}
        </Section>

        <Section title={t("handoffTitle")} icon={<Hand />}>
          {d.needsHuman ? (
            <div className="flex flex-col gap-1 rounded-lg border border-warning/25 bg-warning-subtle px-3 py-2 text-13 text-warning-text">
              <span className="font-medium">{t("handoffYes")}</span>
              {d.handoffReason ? <span>{t("handoffReason", { reason: d.handoffReason })}</span> : null}
            </div>
          ) : (
            <p className="text-13 text-fg-secondary">{t("handoffNo")}</p>
          )}
        </Section>

        <Section
          title={t("toolsTitle")}
          icon={<Wrench />}
          aside={<Badge size="sm" tone="neutral">{fmt.number(d.toolCalls.length)}</Badge>}
        >
          {d.toolCalls.length === 0 ? (
            <p className="text-13 text-fg-secondary">{t("toolsNone")}</p>
          ) : (
            <ol className="relative flex flex-col gap-3 border-s border-line ps-4">
              {d.toolCalls.map((call, i) => (
                <li key={i} className="relative">
                  <span
                    aria-hidden
                    className={cn(
                      "absolute -start-[1.4rem] top-2.5 flex size-3 items-center justify-center rounded-full ring-4 ring-surface",
                      call.ok ? "bg-success" : "bg-danger",
                    )}
                  />
                  <details className="group rounded-lg border border-line bg-surface open:shadow-xs">
                    <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 [&::-webkit-details-marker]:hidden">
                      <ChevronRight className="size-3.5 shrink-0 text-fg-tertiary transition-transform group-open:rotate-90 rtl:rotate-180" />
                      <code className="truncate font-mono text-13 font-semibold text-ai-text">{call.name}</code>
                      <span className="ms-auto flex shrink-0 items-center gap-2 text-11 text-fg-tertiary tabular">
                        {t("ms", { n: fmt.number(call.latencyMs) })}
                        {call.ok ? <CheckCircle2 className="size-3.5 text-success" /> : <XCircle className="size-3.5 text-danger" />}
                      </span>
                    </summary>
                    <div className="flex flex-col gap-2 border-t border-line-subtle px-3 py-2.5">
                      <span className="text-11 font-medium uppercase tracking-wide text-fg-tertiary">{t("args")}</span>
                      <pre className="max-h-48 overflow-auto rounded-md bg-subtle p-2 font-mono text-xs leading-relaxed text-fg-secondary">
                        {JSON.stringify(call.args, null, 2)}
                      </pre>
                      {call.resultSummary ? (
                        <>
                          <span className="text-11 font-medium uppercase tracking-wide text-fg-tertiary">{t("result")}</span>
                          <p className="whitespace-pre-line text-13 text-fg-secondary">{call.resultSummary}</p>
                        </>
                      ) : null}
                    </div>
                  </details>
                </li>
              ))}
            </ol>
          )}
        </Section>

        <Section title={t("sourcesTitle")} icon={<BookOpen />}>
          {d.sources.length === 0 ? (
            <p className="text-13 text-fg-secondary">{t("sourcesNone")}</p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {d.sources.map((s, i) => (
                <li key={`${s.kind}-${s.id}-${i}`} className="flex items-center gap-2 rounded-lg border border-line-subtle px-3 py-2 text-13">
                  <Badge size="sm" tone="ai">
                    {t.has(`sourceKinds.${s.kind}`) ? t(`sourceKinds.${s.kind}`) : s.kind}
                  </Badge>
                  <span className="truncate">{s.title ?? <span className="font-mono text-xs text-fg-tertiary">{s.id}</span>}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </Card>
  );
}
