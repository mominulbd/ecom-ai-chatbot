"use client";

import type { SetupChecklist as SetupChecklistData, SetupStepKey } from "@ecom/contracts";
import { ArrowRight, Check, PartyPopper, PlayCircle } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import type { Formatter } from "@/hooks/use-format";
import { cn } from "@/lib/utils";

export const SETUP_STEP_HREF: Record<SetupStepKey, string> = {
  create_workspace: "/settings",
  connect_facebook: "/channels",
  connect_instagram: "/channels",
  connect_whatsapp: "/channels",
  add_products: "/products",
  set_delivery_zones: "/settings?tab=delivery",
  configure_ai: "/ai/persona",
  add_knowledge: "/ai/knowledge",
  test_in_lab: "/ai/test-lab",
  invite_team: "/team",
};

function ProgressRing({ value, label }: { value: number; label: string }) {
  const r = 22;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative size-14 shrink-0">
      <svg viewBox="0 0 52 52" className="size-14 -rotate-90" aria-hidden>
        <circle cx="26" cy="26" r={r} fill="none" stroke="var(--bg-muted)" strokeWidth="5" />
        <circle
          cx="26"
          cy="26"
          r={r}
          fill="none"
          stroke="var(--brand-primary)"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - value)}
          className="transition-[stroke-dashoffset] duration-700"
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-xs font-semibold tabular">{label}</span>
    </div>
  );
}

export function SetupChecklist({
  data,
  loading,
  error,
  onRetry,
  fmt,
}: {
  data: SetupChecklistData | undefined;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  fmt: Formatter;
}) {
  const t = useTranslations("home.checklist");

  if (error) {
    return (
      <Card>
        <ErrorState size="sm" error={error} onRetry={onRetry} />
      </Card>
    );
  }

  if (loading || !data) {
    return (
      <Card>
        <div className="flex flex-col gap-4 p-5">
          <div className="flex items-center gap-3">
            <Skeleton shape="circle" className="size-14" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="w-1/2" />
              <Skeleton className="h-3 w-3/4" />
            </div>
          </div>
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-10 rounded-lg" />
          ))}
        </div>
      </Card>
    );
  }

  const ratio = data.total ? data.completed / data.total : 0;
  const allDone = data.completed >= data.total;
  // Show unfinished steps first, keep done ones at the bottom.
  const steps = [...data.steps].sort((a, b) => Number(a.done) - Number(b.done));

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-4 border-b border-line bg-[linear-gradient(135deg,var(--brand-primary-subtle),transparent_70%)] px-5 py-4">
        <ProgressRing value={ratio} label={fmt.percent(Math.round(ratio * 100))} />
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 className="text-base font-semibold">{t("title")}</h3>
          <p className="text-13 text-fg-secondary">{t("description")}</p>
          <span className="text-xs font-medium text-brand-text">{t("progress", { done: fmt.number(data.completed), total: fmt.number(data.total) })}</span>
        </div>
      </div>
      {allDone ? (
        <CardContent className="flex flex-col items-center gap-2 py-8 text-center">
          <div className="flex size-11 items-center justify-center rounded-full bg-success-subtle text-success-text">
            <PartyPopper className="size-5" />
          </div>
          <p className="font-semibold">{t("allDoneTitle")}</p>
          <p className="text-13 text-fg-secondary">{t("allDoneDescription")}</p>
        </CardContent>
      ) : (
        <ul className="flex flex-col p-2">
          {steps.map((step) => (
            <li key={step.key}>
              <div
                className={cn(
                  "group flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors",
                  step.done ? "opacity-70" : "hover:bg-hover",
                )}
              >
                <span
                  className={cn(
                    "flex size-6 shrink-0 items-center justify-center rounded-full border-2",
                    step.done ? "border-success bg-success text-white" : "border-line-strong text-transparent",
                  )}
                >
                  <Check className="size-3.5" strokeWidth={3} />
                </span>
                <Link href={SETUP_STEP_HREF[step.key]} className="flex min-w-0 flex-1 flex-col focus-visible:outline-none">
                  <span className={cn("flex items-center gap-2 text-sm font-medium", step.done && "text-fg-secondary line-through decoration-fg-tertiary/50")}>
                    {t(`steps.${step.key}.title`)}
                    {step.optional && !step.done ? (
                      <Badge size="sm" tone="outline">
                        {t("optional")}
                      </Badge>
                    ) : null}
                  </span>
                  {!step.done ? <span className="truncate text-xs text-fg-tertiary">{t(`steps.${step.key}.description`)}</span> : null}
                </Link>
                {!step.done && step.tutorialSlug ? (
                  <Link
                    href={`/tutorials?v=${encodeURIComponent(step.tutorialSlug)}`}
                    className="hidden items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-ai-text hover:bg-ai-subtle sm:inline-flex"
                  >
                    <PlayCircle className="size-3.5" />
                    {t("watch")}
                  </Link>
                ) : null}
                {!step.done ? (
                  <Link href={SETUP_STEP_HREF[step.key]} aria-label={t("start")} className="rounded-md p-1 text-fg-tertiary group-hover:text-brand-text">
                    <ArrowRight className="size-4 rtl:rotate-180" />
                  </Link>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

