"use client";

import type { MeResponse } from "@ecom/contracts";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { RealtimeProvider } from "@/lib/realtime";
import { SessionProvider } from "@/lib/session";
import { cn } from "@/lib/utils";
import { AppSidebar, SIDEBAR_COOKIE } from "./app-sidebar";
import { ImpersonationBanner } from "./impersonation-banner";
import { MobileTabBar } from "./mobile-tab-bar";
import { RealtimeBridge } from "./realtime-bridge";
import { TopBar } from "./top-bar";

/**
 * Merchant app frame: always-dark sidebar (256 / 72 collapsed) + top bar + content.
 * Mobile: sidebar in a sheet + bottom tab bar.
 */
export function AppShell({
  me,
  workspaceId,
  initialCollapsed,
  children,
}: {
  me: MeResponse;
  workspaceId: string | null;
  initialCollapsed: boolean;
  children: React.ReactNode;
}) {
  const t = useTranslations("common.nav");
  const pathname = usePathname();
  const [collapsed, setCollapsed] = React.useState(initialCollapsed);
  const [mobileOpen, setMobileOpen] = React.useState(false);

  React.useEffect(() => setMobileOpen(false), [pathname]);

  const toggleCollapsed = React.useCallback(() => {
    setCollapsed((c) => {
      const next = !c;
      document.cookie = `${SIDEBAR_COOKIE}=${next ? "collapsed" : "expanded"}; path=/; max-age=31536000; samesite=lax`;
      return next;
    });
  }, []);

  // "[" toggles the sidebar (Linear-style), ignoring typing contexts.
  React.useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      if (e.key === "[" && !e.metaKey && !e.ctrlKey && !e.altKey) toggleCollapsed();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleCollapsed]);

  return (
    <SessionProvider initialMe={me} initialWorkspaceId={workspaceId}>
      <RealtimeProvider>
        <RealtimeBridge>
          <div className="flex min-h-dvh flex-col">
            {me.impersonation ? <ImpersonationBanner info={me.impersonation} /> : null}
            <div className="flex min-h-0 flex-1">
              <aside
                className={cn(
                  "sticky top-0 hidden h-dvh shrink-0 transition-[width] duration-200 ease-out lg:block",
                  collapsed ? "w-[72px]" : "w-64",
                )}
              >
                <AppSidebar collapsed={collapsed} onToggleCollapsed={toggleCollapsed} />
              </aside>

              <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
                <SheetContent side="left" width="sm" theme="dark" hideClose className="w-[288px] border-sidebar-line bg-sidebar p-0 sm:max-w-[288px]">
                  <SheetTitle className="sr-only">{t("mainNavigation")}</SheetTitle>
                  <AppSidebar collapsed={false} mobile onNavigate={() => setMobileOpen(false)} />
                </SheetContent>
              </Sheet>

              <div className="flex min-w-0 flex-1 flex-col">
                <TopBar onOpenMobileNav={() => setMobileOpen(true)} />
                <main id="main" className="flex-1 pb-20 lg:pb-0">
                  {children}
                </main>
              </div>
            </div>
            <MobileTabBar onMore={() => setMobileOpen(true)} />
          </div>
        </RealtimeBridge>
      </RealtimeProvider>
    </SessionProvider>
  );
}
