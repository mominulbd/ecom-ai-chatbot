"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useTranslations } from "next-intl";
import { useTheme } from "@/components/providers/theme";
import { IconButton } from "@/components/ui/icon-button";
import { SegmentedControl } from "@/components/ui/segmented-control";

/** Icon button that cycles light → dark → system. */
export function ThemeToggle() {
  const t = useTranslations("common.theme");
  const { theme, setTheme } = useTheme();
  const next = theme === "light" ? "dark" : theme === "dark" ? "system" : "light";
  const icon = theme === "light" ? <Sun /> : theme === "dark" ? <Moon /> : <Monitor />;
  return <IconButton label={`${t("toggle")} (${t(theme)})`} icon={icon} onClick={() => setTheme(next)} />;
}

/** Three-way segmented theme picker (user menu / settings). */
export function ThemeSegmented({ onDark }: { onDark?: boolean }) {
  const t = useTranslations("common.theme");
  const { theme, setTheme } = useTheme();
  return (
    <SegmentedControl
      label={t("label")}
      value={theme}
      onValueChange={setTheme}
      size="sm"
      onDark={onDark}
      options={[
        { value: "light", label: t("light"), icon: <Sun /> },
        { value: "dark", label: t("dark"), icon: <Moon /> },
        { value: "system", label: t("system"), icon: <Monitor /> },
      ]}
    />
  );
}
