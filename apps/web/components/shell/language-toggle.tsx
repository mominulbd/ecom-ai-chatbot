"use client";

import { Languages } from "lucide-react";
import { useTranslations } from "next-intl";
import { useLocaleSwitcher } from "@/components/providers/locale";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { cn } from "@/lib/utils";

/**
 * বাংলা / English switch. `variant="segmented"` shows both options; `"ghost"` is a compact
 * single button that flips the language (auth pages, landing header).
 */
export function LanguageToggle({
  variant = "segmented",
  onDark,
  persist,
  className,
}: {
  variant?: "segmented" | "ghost";
  onDark?: boolean;
  persist?: boolean;
  className?: string;
}) {
  const t = useTranslations("common.language");
  const { locale, setLocale, pending } = useLocaleSwitcher({ persist });

  if (variant === "ghost") {
    const next = locale === "bn" ? "en" : "bn";
    return (
      <button
        type="button"
        onClick={() => setLocale(next)}
        disabled={pending}
        aria-label={t("switch")}
        className={cn(
          "inline-flex h-9 items-center gap-2 rounded-md px-3 text-13 font-medium transition-colors focus-visible:shadow-focus focus-visible:outline-none disabled:opacity-60",
          onDark ? "text-slate-300 hover:bg-white/10 hover:text-white" : "text-fg-secondary hover:bg-hover hover:text-fg",
          className,
        )}
      >
        <Languages className="size-4" />
        <span lang={next}>{t(next)}</span>
      </button>
    );
  }

  return (
    <SegmentedControl
      label={t("label")}
      value={locale}
      onValueChange={setLocale}
      size="sm"
      onDark={onDark}
      className={className}
      options={[
        { value: "bn", label: <span lang="bn">{t("bn")}</span> },
        { value: "en", label: <span lang="en">EN</span> },
      ]}
    />
  );
}
