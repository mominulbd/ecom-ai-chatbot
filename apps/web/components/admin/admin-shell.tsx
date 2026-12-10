"use client";

import type { MeResponse } from "@ecom/contracts";
import {
  ArrowLeft,
  Building2,
  Flag,
  Gauge,
  Menu,
  RadioTower,
  Sparkles,
  Webhook,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";
import { LogoMark } from "@/components/shell/logo";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { IconButton } from "@/components/ui/icon-button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

interface AdminNavItem {
  href: string;
  key: "overview" | "tenants" | "channels" | "webhooks" | "aiCost" | "flags";
  Icon: LucideIcon;
  exact?: boolean;
}

const SECTIONS: { key: "operate" | "platform"; items: AdminNavItem[] }[] = [
  {
    key: "operate",
    items: [
      { href: "/admin", key: "overview", Icon: Gauge, exact: true },
      { href: "/admin/tenants", key: "tenants", Icon: Building2 },
      { href: "/admin/channels", key: "channels", Icon: RadioTower },
      { href: "/admin/webhooks", key: "webhooks", Icon: Webhook },
    ],
  },
  {
    key: "platform",
    items: [
      { href: "/admin/ai-cost", key: "aiCost", Icon: Sparkles },
      { href: "/admin/flags", key: "flags", Icon: Flag },
    ],
  },
];

function isActive(pathname: string, item: AdminNavItem) {
  return item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
}

function AdminNav({ onNavigate }: { onNavigate?: () => void }) {
  const t = useTranslations("common.adminShell");
  const pathname = usePathname();
  return (
    <nav className="flex flex-1 flex-col gap-6 overflow-y-auto px-3 py-4" aria-label={t("title")}>
      {SECTIONS.map((section) => (
        <div key={section.key} className="flex flex-col gap-0.5">
          <span className="px-3 pb-1.5 text-11 font-semibold tracking-wider text-sidebar-label uppercase">{t(`sections.${section.key}`)}</span>
          {section.items.map((item) => {
            const active = isActive(pathname, item);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex h-9 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors focus-visible:shadow-focus focus-visible:outline-none",
                  active ? "bg-nav-active text-nav-text-active" : "text-fg-secondary hover:bg-nav-hover hover:text-fg",
                )}
              >
                {active ? <span className="absolute inset-y-2 start-0 w-0.5 rounded-full bg-nav-accent" /> : null}
                <item.Icon className="size-[18px] shrink-0" />
                {t(`nav.${item.key}`)}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

function AdminSidebar({ me, onNavigate }: { me: MeResponse; onNavigate?: () => void }) {
  const t = useTranslations("common.adminShell");
  return (
    <div data-theme="dark" className="flex h-full flex-col bg-sidebar text-fg">
      <div className="flex h-14 items-center gap-2.5 border-b border-sidebar-line px-4">
        <LogoMark size={28} />
        <span className="text-sm font-semibold">{t("title")}</span>
        <Badge tone="danger" size="sm" className="ms-auto">
          {t("badge")}
        </Badge>
      </div>
      <AdminNav onNavigate={onNavigate} />
      <div className="flex flex-col gap-3 border-t border-sidebar-line p-3">
        <Link
          href="/home"
          className="flex h-9 items-center gap-2 rounded-md px-3 text-13 font-medium text-fg-secondary transition-colors hover:bg-nav-hover hover:text-fg"
        >
          <ArrowLeft className="size-4" />
          {t("backToApp")}
        </Link>
        <div className="flex items-center gap-2.5 rounded-lg bg-sidebar-elevated px-3 py-2.5">
          <Avatar name={me.user.name} src={me.user.image} size="sm" />
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-13 font-medium">{me.user.name}</span>
            <span className="truncate text-11 text-sidebar-label">
              {t("role")}: <span className="font-mono">{me.platform?.role}</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Admin console shell: English only, desktop-first, always-dark sidebar with a clear ADMIN marker. */
export function AdminShell({ me, environment, children }: { me: MeResponse; environment: string; children: React.ReactNode }) {
  const t = useTranslations("common.adminShell");
  const [mobileOpen, setMobileOpen] = React.useState(false);
  return (
    <div lang="en" className="flex min-h-dvh bg-canvas">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 lg:block">
        <AdminSidebar me={me} />
      </aside>
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" theme="dark" width="sm" hideClose className="w-64 p-0">
          <SheetTitle className="sr-only">{t("title")}</SheetTitle>
          <AdminSidebar me={me} onNavigate={() => setMobileOpen(false)} />
        </SheetContent>
      </Sheet>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-surface/90 px-4 backdrop-blur-md lg:px-6">
          <IconButton label="Menu" icon={<Menu />} variant="ghost" className="lg:hidden" onClick={() => setMobileOpen(true)} />
          <Badge tone={environment === "production" ? "danger" : "warning"} dot>
            {environment === "production" ? t("environment") : environment}
          </Badge>
          <span className="hidden text-13 text-fg-tertiary sm:inline">
            {t("signedInAs")} <span className="font-medium text-fg-secondary">{me.user.email}</span>
          </span>
          <div className="ms-auto flex items-center gap-1">
            <ThemeToggle />
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
