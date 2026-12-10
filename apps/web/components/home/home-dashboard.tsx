"use client";

import type { KpiRange, Tutorial } from "@ecom/contracts";
import {
  ArrowRight,
  BookOpen,
  Brain,
  CheckCircle2,
  FlaskConical,
  Inbox,
  MessagesSquare,
  Package,
  PlayCircle,
  Plug,
  Sparkles,
  UserPlus,
} from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { SkeletonListItem } from "@/components/ui/skeleton";
import { useFormat } from "@/hooks/use-format";
import { dhakaHour } from "@/lib/format";
import { useApiQuery } from "@/lib/query";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { ConversationRow } from "./conversation-row";
import { KpiTiles } from "./kpi-tiles";
import { SetupChecklist } from "./setup-checklist";

function greetingKey(hour: number): "morning" | "afternoon" | "evening" | "night" {
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  if (hour >= 17 && hour < 21) return "evening";
  return "night";
}

function RecentConversations() {
  const t = useTranslations("home.recent");
  const fmt = useFormat();
  const q = useApiQuery("listConversations", { query: { limit: 6, filter: "all" } });

  return (
    <Card className="flex flex-col">
      <CardHeader
        icon={<MessagesSquare />}
        title={t("title")}
        description={t("description")}
        actions={
          <Link href="/inbox" className={buttonVariants({ variant: "ghost", size: "sm" })}>
            {t("viewAll")}
            <ArrowRight className="rtl:rotate-180" />
          </Link>
        }
      />
      <div className="flex-1 px-2 pb-2">
        {q.isPending ? (
          <div className="px-3">
            {Array.from({ length: 5 }, (_, i) => (
              <SkeletonListItem key={i} />
            ))}
          </div>
        ) : q.isError ? (
          <ErrorState size="sm" error={q.error} onRetry={() => void q.refetch()} retrying={q.isFetching} />
        ) : q.data.items.length === 0 ? (
          <EmptyState
            size="sm"
            icon={<Inbox />}
            title={t("emptyTitle")}
            description={t("emptyDescription")}
            actions={
              <>
                <Link href="/channels" className={buttonVariants({ size: "sm" })}>
                  <Plug />
                  {t("emptyConnect")}
                </Link>
                <Link href="/ai/test-lab" className={buttonVariants({ variant: "ai-subtle", size: "sm" })}>
                  <FlaskConical />
                  {t("emptyTest")}
                </Link>
              </>
            }
          />
        ) : (
          <ul className="flex flex-col">
            {q.data.items.map((c) => (
              <li key={c.id}>
                <ConversationRow c={c} fmt={fmt} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

function NeedsHuman() {
  const t = useTranslations("home.handoff");
  const fmt = useFormat();
  const q = useApiQuery("listConversations", { query: { limit: 4, filter: "waiting" } });
  return (
    <Card>
      <CardHeader title={t("title")} description={t("description")} />
      <CardContent className="px-2 pb-2">
        {q.isPending ? (
          <div className="px-3">
            <SkeletonListItem />
            <SkeletonListItem />
          </div>
        ) : q.isError ? (
          <ErrorState size="sm" error={q.error} onRetry={() => void q.refetch()} />
        ) : q.data.items.length === 0 ? (
          <div className="flex items-center gap-3 px-3 py-4">
            <span className="flex size-9 items-center justify-center rounded-full bg-success-subtle text-success-text">
              <CheckCircle2 className="size-[18px]" />
            </span>
            <div className="flex flex-col">
              <span className="text-sm font-medium">{t("emptyTitle")}</span>
              <span className="text-13 text-fg-tertiary">{t("emptyDescription")}</span>
            </div>
          </div>
        ) : (
          <ul className="flex flex-col">
            {q.data.items.map((c) => (
              <li key={c.id} className="flex flex-col">
                <ConversationRow c={c} fmt={fmt} />
                {c.handoffReason ? <p className="-mt-1 mb-1 truncate ps-16 pe-3 text-xs text-warning-text">{c.handoffReason}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function AiCard({ repliesToday }: { repliesToday: number | undefined }) {
  const t = useTranslations("home.ai");
  const fmt = useFormat();
  const links = [
    { href: "/ai/test-lab", label: t("testLab"), Icon: FlaskConical },
    { href: "/ai/knowledge", label: t("knowledge"), Icon: Brain },
    { href: "/ai/persona", label: t("persona"), Icon: Sparkles },
  ];
  return (
    <Card tint="ai" className="overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute -end-10 -top-10 size-40 rounded-full bg-ai/10 blur-2xl" />
      <CardContent className="relative flex flex-col gap-4 pt-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-lg bg-ai text-white shadow-sm">
              <Sparkles className="size-[18px]" />
            </span>
            <h3 className="text-base font-semibold">{t("title")}</h3>
          </div>
          <div className="flex flex-col items-end">
            <span className="text-2xl font-semibold text-ai-text tabular">{repliesToday === undefined ? "—" : fmt.number(repliesToday, 0)}</span>
            <span className="text-11 text-fg-tertiary">{t("repliesToday")}</span>
          </div>
        </div>
        <p className="text-13 text-fg-secondary">{t("description")}</p>
        <div className="grid grid-cols-3 gap-2">
          {links.map(({ href, label, Icon }) => (
            <Link
              key={href}
              href={href}
              className="flex flex-col items-center gap-1.5 rounded-lg border border-line bg-surface px-2 py-3 text-center text-xs font-medium text-fg-secondary transition-colors hover:border-ai/40 hover:text-ai-text focus-visible:shadow-focus focus-visible:outline-none"
            >
              <Icon className="size-[18px]" />
              {label}
            </Link>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function QuickActions() {
  const t = useTranslations("home.quick");
  const { can } = useSession();
  const items = [
    { href: "/products?new=1", label: t("addProduct"), Icon: Package, show: can("owner", "admin") },
    { href: "/orders?new=1", label: t("newOrder"), Icon: CheckCircle2, show: true },
    { href: "/team", label: t("invite"), Icon: UserPlus, show: can("owner", "admin") },
    { href: "/channels", label: t("channels"), Icon: Plug, show: true },
  ].filter((i) => i.show);
  return (
    <Card>
      <CardHeader title={t("title")} />
      <CardContent className="grid grid-cols-2 gap-2">
        {items.map(({ href, label, Icon }) => (
          <Link
            key={href}
            href={href}
            className="flex items-center gap-2.5 rounded-lg border border-line px-3 py-2.5 text-13 font-medium transition-colors hover:border-brand/40 hover:bg-brand-subtle hover:text-brand-text focus-visible:shadow-focus focus-visible:outline-none"
          >
            <Icon className="size-4 text-fg-tertiary" />
            {label}
          </Link>
        ))}
      </CardContent>
    </Card>
  );
}

function TutorialsTeaser() {
  const t = useTranslations("home.help");
  const fmt = useFormat();
  const q = useApiQuery("listTutorials", undefined, { staleTime: 10 * 60_000 });
  const items: Tutorial[] = (q.data?.items ?? []).slice(0, 3);
  if (q.isError || (q.isSuccess && items.length === 0)) return null;
  return (
    <Card>
      <CardHeader
        icon={<BookOpen />}
        title={t("title")}
        description={t("description")}
        actions={
          <Link href="/tutorials" className={buttonVariants({ variant: "ghost", size: "sm" })}>
            {t("open")}
          </Link>
        }
      />
      <CardContent className="flex flex-col gap-1 px-2 pb-2">
        {q.isPending
          ? Array.from({ length: 3 }, (_, i) => <SkeletonListItem key={i} className="px-3" />)
          : items.map((v) => (
              <Link
                key={v.id}
                href={`/tutorials?v=${encodeURIComponent(v.slug)}`}
                className="group flex items-center gap-3 rounded-lg px-3 py-2 transition-colors hover:bg-hover"
              >
                <span className="relative flex h-11 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted">
                  {v.thumbnailUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={v.thumbnailUrl} alt="" className="absolute inset-0 size-full object-cover" loading="lazy" />
                  ) : null}
                  <PlayCircle className="relative size-5 text-white drop-shadow" />
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-13 font-medium">{fmt.locale === "bn" ? v.title.bn : v.title.en}</span>
                  <span className="text-xs text-fg-tertiary">{t("minutes", { count: fmt.number(Math.max(1, Math.round(v.durationSec / 60)), 0) })}</span>
                </span>
              </Link>
            ))}
      </CardContent>
    </Card>
  );
}

/** L1 Home: greeting, 4 KPI tiles, recent conversations, setup checklist, handoffs, AI + help cards. */
export function HomeDashboard() {
  const t = useTranslations("home");
  const fmt = useFormat();
  const { me, workspace } = useSession();
  const [range, setRange] = useState<KpiRange>("today");

  const kpis = useApiQuery("homeKpis", { query: { range } }, { placeholderData: (prev) => prev });
  const setup = useApiQuery("homeSetup");
  const firstName = me.user.name.split(/\s+/)[0] ?? me.user.name;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1">
          <p className="text-13 font-medium text-fg-tertiary">{fmt.weekday(new Date())}, {fmt.date(new Date())}</p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{t(`greeting.${greetingKey(dhakaHour())}`, { name: firstName })}</h1>
          <p className="text-sm text-fg-secondary">{t("subtitle", { workspace: workspace?.name ?? "" })}</p>
        </div>
        <div className="flex items-center gap-2">
          <SegmentedControl<KpiRange>
            label={t("range.label")}
            value={range}
            onValueChange={setRange}
            options={[
              { value: "today", label: t("range.today") },
              { value: "7d", label: t("range.7d") },
              { value: "30d", label: t("range.30d") },
            ]}
          />
          <Link href="/inbox" className={cn(buttonVariants({ size: "sm" }), "hidden sm:inline-flex")}>
            <Inbox />
            {t("kpi.openInbox")}
          </Link>
        </div>
      </div>

      {kpis.isError && !kpis.data ? (
        <Card>
          <ErrorState size="sm" error={kpis.error} onRetry={() => void kpis.refetch()} retrying={kpis.isFetching} />
        </Card>
      ) : (
        <div className={cn("transition-opacity", kpis.isPlaceholderData && "opacity-60")}>
          <KpiTiles data={kpis.data} loading={kpis.isPending} fmt={fmt} />
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          <RecentConversations />
          <div className="grid gap-6 md:grid-cols-2">
            <NeedsHuman />
            <AiCard repliesToday={kpis.data?.aiRepliesToday} />
          </div>
        </div>
        <div className="flex flex-col gap-6">
          <SetupChecklist data={setup.data} loading={setup.isPending} error={setup.isError ? setup.error : null} onRetry={() => void setup.refetch()} fmt={fmt} />
          <QuickActions />
          <TutorialsTeaser />
        </div>
      </div>
    </div>
  );
}
