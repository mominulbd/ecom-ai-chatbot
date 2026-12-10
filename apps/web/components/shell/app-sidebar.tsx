"use client";

import { ChevronDown, PanelLeftClose, PanelLeftOpen, Sparkles } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tooltip } from "@/components/ui/tooltip";
import { useFormat } from "@/hooks/use-format";
import { useApiQuery } from "@/lib/query";
import { useSession } from "@/lib/session";
import { COOKIES } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { Logo } from "./logo";
import { NAV_FOOTER, NAV_SECTIONS, type NavItem, isActivePath, isGroupActive } from "./nav-config";
import { UserMenu } from "./user-menu";
import { WorkspaceSwitcher } from "./workspace-switcher";

export const SIDEBAR_COOKIE = COOKIES.sidebar;

function useBadges() {
  const { workspaceId } = useSession();
  const counts = useApiQuery("conversationCounts", undefined, { enabled: Boolean(workspaceId), refetchInterval: 60_000 });
  return {
    inboxUnread: counts.data?.unread ?? 0,
    waitingOnHuman: counts.data?.waitingOnHuman ?? 0,
  };
}

function NavLink({
  item,
  collapsed,
  active,
  badge,
  nested,
  onNavigate,
}: {
  item: NavItem;
  collapsed: boolean;
  active: boolean;
  badge?: number;
  nested?: boolean;
  onNavigate?: () => void;
}) {
  const t = useTranslations("common.nav");
  const fmt = useFormat();
  const Icon = item.icon;
  const label = t(item.key);
  const link = (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group relative flex items-center gap-3 rounded-lg text-sm font-medium outline-none transition-colors",
        "focus-visible:shadow-focus",
        collapsed ? "mx-auto size-10 justify-center" : nested ? "h-8 ps-9 pe-2.5 text-13" : "h-9 px-2.5",
        active ? "bg-nav-active text-nav-text-active" : "text-slate-400 hover:bg-nav-hover hover:text-slate-100",
      )}
    >
      {active && !nested ? <span aria-hidden className="absolute inset-y-1.5 start-0 w-[3px] rounded-full bg-nav-accent" /> : null}
      {nested ? (
        <span aria-hidden className={cn("absolute start-[18px] size-1.5 rounded-full", active ? "bg-violet-400" : "bg-slate-600 group-hover:bg-slate-400")} />
      ) : (
        <Icon
          className={cn(
            "size-[18px] shrink-0 transition-colors",
            active ? (item.ai ? "text-violet-300" : "text-indigo-300") : "text-slate-500 group-hover:text-slate-300",
          )}
        />
      )}
      {collapsed ? null : <span className="min-w-0 flex-1 truncate">{label}</span>}
      {badge ? (
        collapsed ? (
          <span className="absolute end-1 top-1 size-2 rounded-full bg-indigo-400 ring-2 ring-sidebar" />
        ) : (
          <span className="rounded-full bg-nav-count px-1.5 py-px text-11 font-semibold text-slate-200 tabular">{fmt.compact(badge)}</span>
        )
      ) : null}
    </Link>
  );
  return collapsed ? (
    <Tooltip content={label} side="right">
      {link}
    </Tooltip>
  ) : (
    link
  );
}

function NavGroup({ item, collapsed, onNavigate }: { item: NavItem; collapsed: boolean; onNavigate?: () => void }) {
  const t = useTranslations("common.nav");
  const pathname = usePathname();
  const active = isGroupActive(pathname, item);
  const [open, setOpen] = React.useState(active);
  React.useEffect(() => {
    if (active) setOpen(true);
  }, [active]);
  const Icon = item.icon;

  if (collapsed) return <NavLink item={item} collapsed active={active} onNavigate={onNavigate} />;

  return (
    <div className="flex flex-col gap-0.5">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={cn(
          "group relative flex h-9 items-center gap-3 rounded-lg px-2.5 text-sm font-medium transition-colors focus-visible:shadow-focus focus-visible:outline-none",
          active ? "text-white" : "text-slate-400 hover:bg-nav-hover hover:text-slate-100",
        )}
      >
        <Icon className={cn("size-[18px] shrink-0", active ? "text-violet-300" : "text-slate-500 group-hover:text-slate-300")} />
        <span className="flex-1 truncate text-start">{t(item.key)}</span>
        <span className="rounded-full bg-violet-500/15 px-1.5 py-px text-[10px] font-semibold tracking-wide text-violet-300">AI</span>
        <ChevronDown className={cn("size-4 text-slate-500 transition-transform", open && "rotate-180")} />
      </button>
      {open ? (
        <div className="relative flex flex-col gap-0.5 before:absolute before:inset-y-1 before:start-[20px] before:w-px before:bg-white/[0.08]">
          {item.children?.map((child) => (
            <NavLink key={child.key} item={child} collapsed={false} nested active={isActivePath(pathname, child.href)} onNavigate={onNavigate} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function AiUsageCard() {
  const t = useTranslations("common");
  const fmt = useFormat();
  const { workspaceId } = useSession();
  const kpis = useApiQuery("homeKpis", { query: { range: "today" } }, { enabled: Boolean(workspaceId), staleTime: 60_000 });
  return (
    <div className="rounded-xl border border-sidebar-line bg-[linear-gradient(135deg,rgb(124_58_237/0.18),rgb(79_70_229/0.08))] p-3">
      <div className="flex items-center gap-2 text-11 font-medium text-violet-200">
        <Sparkles className="size-3.5" />
        {t("topbar.aiRepliesToday")}
      </div>
      <div className="mt-1 text-xl font-semibold text-white tabular">{kpis.data ? fmt.number(kpis.data.aiRepliesToday) : "—"}</div>
    </div>
  );
}

/**
 * The merchant app sidebar — ALWAYS DARK (data-theme="dark" scopes the dark tokens).
 * 256px expanded, 72px collapsed (state in a cookie so SSR renders the right width).
 */
export function AppSidebar({
  collapsed,
  onToggleCollapsed,
  mobile,
  onNavigate,
}: {
  collapsed: boolean;
  onToggleCollapsed?: () => void;
  mobile?: boolean;
  onNavigate?: () => void;
}) {
  const t = useTranslations("common.nav");
  const pathname = usePathname();
  const badges = useBadges();
  const isCollapsed = collapsed && !mobile;

  return (
    <div data-theme="dark" className={cn("flex h-full flex-col bg-sidebar text-slate-300", !mobile && "border-e border-sidebar-line")}>
      <div className={cn("flex h-16 shrink-0 items-center gap-2", isCollapsed ? "justify-center px-2" : "justify-between px-4")}>
        <Link href="/home" onClick={onNavigate} className="rounded-md focus-visible:shadow-focus focus-visible:outline-none" aria-label="Ecom AI Chat">
          <Logo onDark compact={isCollapsed} />
        </Link>
        {!mobile && !isCollapsed && onToggleCollapsed ? (
          <Tooltip content={t("collapse")} side="right">
            <button
              type="button"
              onClick={onToggleCollapsed}
              aria-label={t("collapse")}
              className="rounded-md p-1.5 text-slate-500 hover:bg-white/[0.06] hover:text-slate-200 focus-visible:shadow-focus focus-visible:outline-none"
            >
              <PanelLeftClose className="size-4" />
            </button>
          </Tooltip>
        ) : null}
      </div>

      <div className={cn("shrink-0 pb-3", isCollapsed ? "px-4" : "px-3")}>
        <WorkspaceSwitcher collapsed={isCollapsed} />
      </div>

      <ScrollArea className="min-h-0 flex-1">
        <nav aria-label={t("mainNavigation")} className={cn("flex flex-col gap-5 pb-4", isCollapsed ? "px-2" : "px-3")}>
          {NAV_SECTIONS.map((section) => (
            <div key={section.key} className="flex flex-col gap-0.5">
              {isCollapsed ? (
                <div className="mx-auto mb-1 h-px w-6 bg-white/[0.08]" aria-hidden />
              ) : (
                <p className="mb-1 px-2.5 text-overline text-sidebar-label">{t(`sections.${section.key}`)}</p>
              )}
              {section.items.map((item) =>
                item.children ? (
                  <NavGroup key={item.key} item={item} collapsed={isCollapsed} onNavigate={onNavigate} />
                ) : (
                  <NavLink
                    key={item.key}
                    item={item}
                    collapsed={isCollapsed}
                    active={isActivePath(pathname, item.href)}
                    badge={item.badge ? badges[item.badge] : undefined}
                    onNavigate={onNavigate}
                  />
                ),
              )}
            </div>
          ))}
        </nav>
      </ScrollArea>

      <div className={cn("flex shrink-0 flex-col gap-2 border-t border-sidebar-line py-3", isCollapsed ? "px-2" : "px-3")}>
        {NAV_FOOTER.map((item) => (
          <NavLink key={item.key} item={item} collapsed={isCollapsed} active={isActivePath(pathname, item.href)} onNavigate={onNavigate} />
        ))}
        {isCollapsed ? null : <AiUsageCard />}
        <UserMenu variant="sidebar" collapsed={isCollapsed} />
        {isCollapsed && onToggleCollapsed ? (
          <Tooltip content={t("expand")} side="right">
            <button
              type="button"
              onClick={onToggleCollapsed}
              aria-label={t("expand")}
              className="mx-auto rounded-md p-2 text-slate-500 hover:bg-white/[0.06] hover:text-slate-200 focus-visible:shadow-focus focus-visible:outline-none"
            >
              <PanelLeftOpen className="size-4" />
            </button>
          </Tooltip>
        ) : null}
      </div>
    </div>
  );
}
