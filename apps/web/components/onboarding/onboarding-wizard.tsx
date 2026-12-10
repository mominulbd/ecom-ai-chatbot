"use client";

import type { ChannelConnection, SetupStepKey } from "@ecom/contracts";
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  CheckCircle2,
  FileSpreadsheet,
  FlaskConical,
  Lightbulb,
  MessageCircle,
  Package,
  PartyPopper,
  PencilLine,
  PlayCircle,
  Plug,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ChannelIcon } from "@/components/ui/channel-icon";
import { ErrorState } from "@/components/ui/error-state";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Stepper } from "@/components/ui/stepper";
import { useFormat } from "@/hooks/use-format";
import { useApiQuery } from "@/lib/query";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { BusinessStep } from "./business-step";

const STEPS = ["business", "channels", "products", "persona", "testlab"] as const;
type StepKey = (typeof STEPS)[number];

const FROM = "from=onboarding";

function useSetupDone() {
  const { workspaceId } = useSession();
  const setup = useApiQuery("homeSetup", undefined, { enabled: Boolean(workspaceId), refetchOnWindowFocus: true });
  const done = React.useCallback((key: SetupStepKey) => setup.data?.steps.find((s) => s.key === key)?.done ?? false, [setup.data]);
  return { setup, done };
}

function StepIntro({ icon, title, description, tone = "brand" }: { icon: React.ReactNode; title: string; description: string; tone?: "brand" | "ai" }) {
  return (
    <div className="flex items-start gap-4">
      <span
        className={cn(
          "flex size-12 shrink-0 items-center justify-center rounded-xl [&_svg]:size-6",
          tone === "ai" ? "bg-ai-subtle text-ai-text" : "bg-brand-subtle text-brand-text",
        )}
      >
        {icon}
      </span>
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold">{title}</h2>
        <p className="text-sm text-fg-secondary">{description}</p>
      </div>
    </div>
  );
}

function DoneBadge({ done, label }: { done: boolean; label: string }) {
  if (!done) return null;
  return (
    <Badge tone="success" icon={<CheckCircle2 />}>
      {label}
    </Badge>
  );
}

function ChannelsStep() {
  const t = useTranslations("onboarding.channels");
  const channels = useApiQuery("listChannels");
  const byKind = (kind: "facebook" | "instagram" | "whatsapp"): ChannelConnection | undefined =>
    channels.data?.items.find((c) =>
      kind === "facebook" ? c.type === "messenger" || c.type === "fb_comments" : c.type === kind,
    );

  const cards = [
    { kind: "facebook" as const, icon: "facebook" as const },
    { kind: "instagram" as const, icon: "instagram" as const },
    { kind: "whatsapp" as const, icon: "whatsapp" as const },
  ];

  return (
    <div className="flex flex-col gap-6">
      <StepIntro icon={<Plug />} title={t("heading")} description={t("description")} />
      {channels.isError ? (
        <ErrorState size="sm" error={channels.error} onRetry={() => void channels.refetch()} />
      ) : (
        <div className="grid gap-4 md:grid-cols-3">
          {cards.map(({ kind, icon }) => {
            const conn = byKind(kind);
            const connected = conn?.status === "active";
            return (
              <div key={kind} className={cn("flex flex-col gap-4 rounded-xl border bg-surface p-5 shadow-xs", connected ? "border-success/40" : "border-line")}>
                <div className="flex items-center justify-between">
                  <ChannelIcon channel={icon} variant="badge" size={40} />
                  {channels.isPending ? (
                    <Skeleton className="h-6 w-20 rounded-full" />
                  ) : connected ? (
                    <Badge tone="success" dot>
                      {t("connected")}
                    </Badge>
                  ) : (
                    <Badge tone="neutral">{t("notConnected")}</Badge>
                  )}
                </div>
                <div className="flex flex-col gap-1">
                  <h3 className="font-semibold">{t(`${kind}.title`)}</h3>
                  <p className="text-13 text-fg-secondary">{conn?.name ?? t(`${kind}.description`)}</p>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <div className="flex flex-col gap-3 rounded-xl border border-dashed border-line bg-subtle p-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-center gap-2 text-13 text-fg-secondary">
          <Lightbulb className="size-4 shrink-0 text-warning" />
          {t("tip")}
        </p>
        <Link href={`/channels?${FROM}`} className={buttonVariants({ size: "sm" })}>
          {t("connect")}
          <ArrowRight className="rtl:rotate-180" />
        </Link>
      </div>
    </div>
  );
}

function ProductsStep({ done }: { done: boolean }) {
  const t = useTranslations("onboarding.products");
  const options = [
    { key: "manual" as const, href: `/products?new=1&${FROM}`, Icon: PencilLine },
    { key: "csv" as const, href: `/products?import=1&${FROM}`, Icon: FileSpreadsheet },
  ];
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between gap-4">
        <StepIntro icon={<Package />} title={t("heading")} description={t("description")} />
        <DoneBadge done={done} label={t("done")} />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {options.map(({ key, href, Icon }) => (
          <Link
            key={key}
            href={href}
            className="group flex items-start gap-4 rounded-xl border border-line bg-surface p-5 shadow-xs transition-[border-color,box-shadow] hover:border-brand/40 hover:shadow-md focus-visible:shadow-focus focus-visible:outline-none"
          >
            <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-muted text-fg-secondary transition-colors group-hover:bg-brand-subtle group-hover:text-brand-text">
              <Icon className="size-5" />
            </span>
            <span className="flex flex-1 flex-col gap-1">
              <span className="font-semibold">{t(`${key}.title`)}</span>
              <span className="text-13 text-fg-secondary">{t(`${key}.description`)}</span>
            </span>
            <ArrowRight className="mt-1 size-4 text-fg-tertiary transition-transform group-hover:translate-x-0.5 group-hover:text-brand-text rtl:rotate-180" />
          </Link>
        ))}
      </div>
    </div>
  );
}

function PersonaStep({ done }: { done: boolean }) {
  const t = useTranslations("onboarding.persona");
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between gap-4">
        <StepIntro tone="ai" icon={<Bot />} title={t("heading")} description={t("description")} />
        <DoneBadge done={done} label={t("done")} />
      </div>
      <div className="grid gap-6 md:grid-cols-[1fr_1fr]">
        <ul className="flex flex-col gap-3">
          {(["tone", "honorific", "language"] as const).map((k) => (
            <li key={k} className="flex items-center gap-3 rounded-lg border border-line bg-surface px-4 py-3 text-sm">
              <Sparkles className="size-4 text-ai" />
              {t(`points.${k}`)}
            </li>
          ))}
        </ul>
        <div className="flex flex-col justify-between gap-4 rounded-xl border border-ai/20 bg-[linear-gradient(135deg,var(--brand-accent-subtle),transparent_70%)] p-5">
          <div className="flex items-center gap-3">
            <span className="flex size-11 items-center justify-center rounded-xl bg-ai text-white shadow-sm">
              <Bot className="size-5" />
            </span>
            <p className="text-13 text-fg-secondary">{t("description")}</p>
          </div>
          <Link href={`/ai/persona?${FROM}`} className={buttonVariants({ variant: "ai", block: true })}>
            <Sparkles />
            {t("open")}
          </Link>
        </div>
      </div>
    </div>
  );
}

function TestlabStep({ done }: { done: boolean }) {
  const t = useTranslations("onboarding.testlab");
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between gap-4">
        <StepIntro tone="ai" icon={<FlaskConical />} title={t("heading")} description={t("description")} />
        <DoneBadge done={done} label={t("done")} />
      </div>
      <div className="flex flex-col gap-3">
        {(["price", "delivery", "order"] as const).map((k) => (
          <Link
            key={k}
            href={`/ai/test-lab?${FROM}&q=${encodeURIComponent(t(`samples.${k}`))}`}
            className="group flex items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3 transition-colors hover:border-ai/40 hover:bg-ai-subtle/40"
          >
            <MessageCircle className="size-4 text-fg-tertiary group-hover:text-ai-text" />
            <span className="flex-1 text-sm">{t(`samples.${k}`)}</span>
            <ArrowRight className="size-4 text-fg-tertiary rtl:rotate-180" />
          </Link>
        ))}
      </div>
      <Link href={`/ai/test-lab?${FROM}`} className={cn(buttonVariants({ variant: "ai", size: "lg" }), "self-start")}>
        <FlaskConical />
        {t("open")}
      </Link>
    </div>
  );
}

/** Onboarding wizard: business info → connect channel → products → AI persona → Test Lab. */
export function OnboardingWizard({ initialStep, createNew }: { initialStep?: string; createNew?: boolean }) {
  const t = useTranslations("onboarding");
  const tc = useTranslations("common");
  const fmt = useFormat();
  const router = useRouter();
  const pathname = usePathname();
  const { me, workspaceId, can } = useSession();

  const hasWorkspace = Boolean(workspaceId) && me.workspaces.length > 0 && !createNew;
  const initialIndex = Math.max(0, STEPS.indexOf((initialStep ?? "business") as StepKey));
  const [index, setIndex] = React.useState(hasWorkspace ? initialIndex : 0);
  const [finished, setFinished] = React.useState(false);
  const step = STEPS[index] ?? "business";

  const workspace = useApiQuery("getWorkspace", undefined, { enabled: hasWorkspace });
  const { done } = useSetupDone();

  const go = React.useCallback(
    (i: number) => {
      const next = Math.max(0, Math.min(STEPS.length - 1, i));
      setIndex(next);
      router.replace(`${pathname}?step=${STEPS[next]}`, { scroll: false });
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [pathname, router],
  );

  const stepDone: Record<StepKey, boolean> = {
    business: hasWorkspace,
    channels: done("connect_facebook") || done("connect_instagram") || done("connect_whatsapp"),
    products: done("add_products"),
    persona: done("configure_ai"),
    testlab: done("test_in_lab"),
  };
  const completed = STEPS.filter((s) => stepDone[s]).length;

  if (finished) {
    return (
      <Card className="mx-auto mt-10 max-w-xl animate-scale-in">
        <div className="flex flex-col items-center gap-4 px-8 py-12 text-center">
          <span className="flex size-16 items-center justify-center rounded-2xl bg-success-subtle text-success-text">
            <PartyPopper className="size-8" />
          </span>
          <h1 className="text-2xl font-semibold">{t("complete.title")}</h1>
          <p className="text-fg-secondary">{t("complete.description")}</p>
          <Link href="/home" className={buttonVariants({ size: "lg" })}>
            {t("complete.goHome")}
            <ArrowRight className="rtl:rotate-180" />
          </Link>
        </div>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col items-center gap-2 pt-4 text-center">
        <Badge tone="brand" icon={<Sparkles />}>
          {t("stepOf", { current: fmt.digits(index + 1), total: fmt.digits(STEPS.length) })}
        </Badge>
        <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-fg-secondary">{t("subtitle")}</p>
      </div>

      <div className="mx-auto w-full max-w-4xl">
        <Stepper
          steps={STEPS.map((s) => ({ title: t(`steps.${s}.title`), hint: t(`steps.${s}.hint`) }))}
          current={index}
          onStepClick={hasWorkspace ? go : undefined}
        />
      </div>

      <div className="mx-auto grid w-full max-w-5xl gap-6 lg:grid-cols-[1fr_260px]">
        <Card className="p-6 sm:p-8">
          {step === "business" ? (
            hasWorkspace && workspace.isPending ? (
              <div className="flex flex-col gap-4">
                <Skeleton className="h-12 w-2/3" />
                <Skeleton className="h-11" />
                <Skeleton className="h-11" />
              </div>
            ) : hasWorkspace && workspace.isError ? (
              <ErrorState size="sm" error={workspace.error} onRetry={() => void workspace.refetch()} />
            ) : (
              <BusinessStep existing={hasWorkspace ? (workspace.data ?? null) : null} canEdit={can("owner", "admin")} onDone={() => go(1)} />
            )
          ) : step === "channels" ? (
            <ChannelsStep />
          ) : step === "products" ? (
            <ProductsStep done={stepDone.products} />
          ) : step === "persona" ? (
            <PersonaStep done={stepDone.persona} />
          ) : (
            <TestlabStep done={stepDone.testlab} />
          )}

          {step !== "business" ? (
            <div className="mt-8 flex flex-col-reverse gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
              <Button variant="ghost" leftIcon={<ArrowLeft className="rtl:rotate-180" />} onClick={() => go(index - 1)}>
                {tc("actions.back")}
              </Button>
              <div className="flex items-center gap-2">
                {index < STEPS.length - 1 ? (
                  <>
                    {!stepDone[step] ? (
                      <Button variant="ghost" onClick={() => go(index + 1)}>
                        {t("skipStep")}
                      </Button>
                    ) : null}
                    <Button rightIcon={<ArrowRight className="rtl:rotate-180" />} onClick={() => go(index + 1)}>
                      {t(`steps.${STEPS[index + 1] ?? "testlab"}.title`)}
                    </Button>
                  </>
                ) : (
                  <Button rightIcon={<CheckCircle2 />} onClick={() => setFinished(true)}>
                    {t("finish")}
                  </Button>
                )}
              </div>
            </div>
          ) : null}
        </Card>

        <aside className="flex flex-col gap-4">
          <Card className="p-5">
            <p className="text-13 font-medium text-fg-secondary">{t("progress", { done: fmt.digits(completed), total: fmt.digits(STEPS.length) })}</p>
            <Progress value={(completed / STEPS.length) * 100} className="mt-3" tone={completed === STEPS.length ? "success" : "brand"} />
            <ul className="mt-4 flex flex-col gap-2">
              {STEPS.map((s, i) => (
                <li key={s} className="flex items-center gap-2 text-13">
                  {stepDone[s] ? (
                    <CheckCircle2 className="size-4 text-success" />
                  ) : (
                    <span className={cn("size-4 rounded-full border-2", i === index ? "border-brand" : "border-line-strong")} />
                  )}
                  <span className={cn(i === index ? "font-medium text-fg" : "text-fg-secondary")}>{t(`steps.${s}.title`)}</span>
                </li>
              ))}
            </ul>
          </Card>
          <Link
            href="/tutorials"
            className="flex items-center gap-3 rounded-xl border border-line bg-surface p-4 text-13 font-medium shadow-xs transition-colors hover:border-ai/40"
          >
            <span className="flex size-9 items-center justify-center rounded-lg bg-ai-subtle text-ai-text">
              <PlayCircle className="size-[18px]" />
            </span>
            {t("watchVideo")}
          </Link>
        </aside>
      </div>
    </div>
  );
}
