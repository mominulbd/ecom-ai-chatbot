"use client";

import { BookOpen, Menu } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { IconButton } from "@/components/ui/icon-button";
import { SearchInput } from "@/components/ui/search-input";
import { Tooltip } from "@/components/ui/tooltip";
import { useRealtimeState } from "@/lib/realtime";
import { cn } from "@/lib/utils";
import { LanguageToggle } from "./language-toggle";
import { NotificationsPopover } from "./notifications-popover";
import { ThemeToggle } from "./theme-toggle";
import { UserMenu } from "./user-menu";

function LiveIndicator() {
  const t = useTranslations("common.realtime");
  const state = useRealtimeState();
  return (
    <Tooltip content={t(state)}>
      <span className="hidden h-7 items-center gap-1.5 rounded-full border border-line px-2.5 text-xs font-medium text-fg-secondary sm:inline-flex" role="status">
        <span className="relative flex size-2">
          {state === "connected" ? <span className="absolute inset-0 animate-ping rounded-full bg-success opacity-50" /> : null}
          <span
            className={cn(
              "relative size-2 rounded-full",
              state === "connected" ? "bg-success" : state === "connecting" ? "bg-warning animate-pulse-soft" : "bg-fg-disabled",
            )}
          />
        </span>
        {t(state)}
      </span>
    </Tooltip>
  );
}

/** 64px top bar: mobile menu, global search (⌘K), live status, notifications, help, language, theme. */
export function TopBar({ onOpenMobileNav }: { onOpenMobileNav: () => void }) {
  const t = useTranslations("common");
  const router = useRouter();

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-3 border-b border-line bg-surface/85 px-4 backdrop-blur-md supports-[backdrop-filter]:bg-surface/70 sm:px-6">
      <IconButton label={t("nav.openMenu")} icon={<Menu />} className="lg:hidden" onClick={onOpenMobileNav} tooltip={false} />

      <form
        role="search"
        className="w-full max-w-md"
        onSubmit={(e) => {
          e.preventDefault();
          const q = String(new FormData(e.currentTarget).get("q") ?? "").trim();
          if (q) router.push(`/inbox?q=${encodeURIComponent(q)}`);
        }}
      >
        <SearchInput name="q" size="sm" shortcut="mod+k" placeholder={t("topbar.searchPlaceholder")} aria-label={t("topbar.searchLabel")} clearLabel={t("actions.clear")} />
      </form>

      <div className="ms-auto flex items-center gap-1.5">
        <LiveIndicator />
        <NotificationsPopover />
        <Tooltip content={t("topbar.help")} side="bottom">
          <Link
            href="/tutorials"
            aria-label={t("topbar.help")}
            className="hidden size-9 items-center justify-center rounded-md text-fg-secondary transition-colors hover:bg-hover hover:text-fg focus-visible:shadow-focus focus-visible:outline-none sm:inline-flex"
          >
            <BookOpen className="size-[18px]" />
          </Link>
        </Tooltip>
        <div className="mx-1 hidden h-6 w-px bg-line md:block" aria-hidden />
        <LanguageToggle persist className="hidden md:inline-flex" />
        <ThemeToggle />
        <div className="lg:hidden">
          <UserMenu variant="compact" />
        </div>
      </div>
    </header>
  );
}
