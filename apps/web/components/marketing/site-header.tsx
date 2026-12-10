"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Logo } from "@/components/shell/logo";
import { LanguageToggle } from "@/components/shell/language-toggle";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function SiteHeader() {
  const t = useTranslations("landing.nav");
  const [scrolled, setScrolled] = React.useState(false);
  const [open, setOpen] = React.useState(false);

  React.useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const links = [
    { href: "/#features", label: t("features") },
    { href: "/#how", label: t("how") },
    { href: "/#trust", label: t("trust") },
    { href: "/#faq", label: t("faq") },
  ];

  return (
    <header
      className={cn(
        "sticky top-0 z-40 transition-[background-color,border-color,box-shadow] duration-200",
        scrolled || open ? "border-b border-line bg-surface/85 shadow-xs backdrop-blur-md" : "border-b border-transparent",
      )}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-4 sm:px-6 lg:px-8">
        <Link href="/" className="rounded-md focus-visible:shadow-focus focus-visible:outline-none">
          <Logo />
        </Link>
        <nav className="hidden items-center gap-1 md:flex">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="rounded-md px-3 py-2 text-sm font-medium text-fg-secondary transition-colors hover:bg-hover hover:text-fg">
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ms-auto flex items-center gap-2">
          <LanguageToggle variant="ghost" className="hidden sm:inline-flex" />
          <Link href="/login" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "hidden sm:inline-flex")}>
            {t("signIn")}
          </Link>
          <Link href="/signup" className={buttonVariants({ size: "sm" })}>
            {t("start")}
          </Link>
          <button
            type="button"
            className="inline-flex size-9 items-center justify-center rounded-md text-fg-secondary hover:bg-hover md:hidden"
            aria-expanded={open}
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((o) => !o)}
          >
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>
      {open ? (
        <nav className="flex flex-col gap-1 border-t border-line px-4 py-3 md:hidden">
          {links.map((l) => (
            <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="rounded-md px-3 py-2.5 text-sm font-medium text-fg-secondary hover:bg-hover">
              {l.label}
            </Link>
          ))}
          <div className="mt-2 flex items-center justify-between border-t border-line pt-3">
            <LanguageToggle variant="ghost" />
            <Link href="/login" className={buttonVariants({ variant: "secondary", size: "sm" })}>
              {t("signIn")}
            </Link>
          </div>
        </nav>
      ) : null}
    </header>
  );
}
