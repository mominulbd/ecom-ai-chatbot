"use client";

import type { MeResponse } from "@ecom/contracts";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type * as React from "react";
import { LanguageToggle } from "@/components/shell/language-toggle";
import { Logo } from "@/components/shell/logo";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { SessionProvider } from "@/lib/session";

/** Focused onboarding frame: no sidebar, brand header, soft tinted canvas. */
export function OnboardingFrame({ me, workspaceId, children }: { me: MeResponse; workspaceId: string | null; children: React.ReactNode }) {
  const t = useTranslations("onboarding");
  return (
    <SessionProvider initialMe={me} initialWorkspaceId={workspaceId}>
      <div className="relative flex min-h-dvh flex-col">
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[420px] bg-[radial-gradient(ellipse_at_top,var(--brand-primary-subtle),transparent_70%)]" />
        <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
          <Logo />
          <div className="flex items-center gap-2">
            <LanguageToggle persist />
            <ThemeToggle />
            {me.workspaces.length > 0 ? (
              <Link href="/home" className="ms-2 rounded-md px-3 py-2 text-13 font-medium text-fg-secondary hover:bg-hover hover:text-fg">
                {t("exit")}
              </Link>
            ) : null}
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 pt-4 pb-16 sm:px-6">
          {children}
        </main>
      </div>
    </SessionProvider>
  );
}
