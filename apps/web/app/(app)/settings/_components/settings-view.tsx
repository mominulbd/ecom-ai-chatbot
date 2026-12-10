"use client";

import { Activity, ArrowUpRight, BarChart3, Building2, Plug, Settings, SlidersHorizontal, Truck, TriangleAlert, Users } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";
import { PageHeader } from "@/components/ui/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSession } from "@/lib/session";
import { ActivityPanel } from "./activity-panel";
import { DangerPanel } from "./danger-panel";
import { GeneralPanel } from "./general-panel";
import { PreferencesPanel } from "./preferences-panel";
import { UsagePanel } from "./usage-panel";

const ALL_TABS = ["general", "preferences", "usage", "activity", "danger"] as const;
type TabKey = (typeof ALL_TABS)[number];
const MANAGER_TABS: ReadonlySet<TabKey> = new Set(["usage", "activity"]);

export function SettingsView() {
  const t = useTranslations("settings");
  const { can } = useSession();
  const isManager = can("owner", "admin");
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const tabs = ALL_TABS.filter((k) => isManager || !MANAGER_TABS.has(k));
  const requested = params.get("tab") as TabKey | null;
  const tab: TabKey = requested && tabs.includes(requested) ? requested : "general";

  const setTab = React.useCallback(
    (next: string) => {
      const sp = new URLSearchParams(params.toString());
      if (next === "general") sp.delete("tab");
      else sp.set("tab", next);
      const qs = sp.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [params, pathname, router],
  );

  const icons: Record<TabKey, React.ReactNode> = {
    general: <Building2 />,
    preferences: <SlidersHorizontal />,
    usage: <BarChart3 />,
    activity: <Activity />,
    danger: <TriangleAlert />,
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} description={t("description")} icon={<Settings />} />
      <nav aria-label={t("shortcuts.heading")} className="grid gap-3 sm:grid-cols-3">
        {(
          [
            { key: "deliveryZones", href: "/orders/delivery-zones", icon: <Truck className="size-4" /> },
            { key: "channels", href: "/channels", icon: <Plug className="size-4" /> },
            { key: "team", href: "/team", icon: <Users className="size-4" /> },
          ] as const
        ).map((s) => (
          <Link
            key={s.key}
            href={s.href}
            className="group flex items-start gap-3 rounded-xl border border-line bg-surface p-4 shadow-xs transition-[box-shadow,border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-line-hover hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-subtle text-brand-text">{s.icon}</span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1 text-sm font-semibold text-fg">
                {t(`shortcuts.${s.key}.title`)}
                <ArrowUpRight className="size-3.5 text-fg-tertiary transition group-hover:text-brand" />
              </span>
              <span className="mt-0.5 block text-13 text-fg-secondary">{t(`shortcuts.${s.key}.desc`)}</span>
            </span>
          </Link>
        ))}
      </nav>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          {tabs.map((k) => (
            <TabsTrigger key={k} value={k} icon={icons[k]} className={k === "danger" ? "data-[state=active]:border-danger data-[state=active]:text-danger-text" : undefined}>
              {t(`tabs.${k}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="general">
          <GeneralPanel />
        </TabsContent>
        <TabsContent value="preferences">
          <PreferencesPanel />
        </TabsContent>
        {isManager ? (
          <>
            <TabsContent value="usage">
              <UsagePanel />
            </TabsContent>
            <TabsContent value="activity">
              <ActivityPanel />
            </TabsContent>
          </>
        ) : null}
        <TabsContent value="danger">
          <DangerPanel />
        </TabsContent>
      </Tabs>
    </div>
  );
}
