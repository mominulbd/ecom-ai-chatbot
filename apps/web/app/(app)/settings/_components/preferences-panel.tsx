"use client";

import type { Locale } from "@ecom/contracts";
import { Building2, Languages, Palette, UserRound } from "lucide-react";
import { useTranslations } from "next-intl";
import type * as React from "react";
import { useLocaleSwitcher } from "@/components/providers/locale";
import { ThemeSegmented } from "@/components/shell/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { useToastError } from "@/hooks/use-api-error";
import { useApiMutation, useApiQuery, useInvalidate, useSetApiData } from "@/lib/query";
import { useSession } from "@/lib/session";

function PreferenceRow({
  icon,
  label,
  hint,
  scope,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  hint: string;
  scope: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="flex min-w-0 gap-3">
        <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-fg-secondary [&_svg]:size-4">{icon}</span>
        <div className="flex min-w-0 flex-col gap-1">
          <span className="flex flex-wrap items-center gap-2 text-sm font-medium text-fg">
            {label}
            {scope}
          </span>
          <span className="text-13 text-fg-tertiary">{hint}</span>
        </div>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

export function PreferencesPanel() {
  const t = useTranslations("settings.preferences");
  const tLang = useTranslations("common.language");
  const { can } = useSession();
  const canEdit = can("owner", "admin");
  const { locale, setLocale, pending } = useLocaleSwitcher({ persist: true });
  const workspace = useApiQuery("getWorkspace");
  const update = useApiMutation("updateWorkspace");
  const setData = useSetApiData();
  const invalidate = useInvalidate();
  const toastError = useToastError();

  const languageOptions: { value: Locale; label: React.ReactNode }[] = [
    { value: "bn", label: <span lang="bn">{tLang("bn")}</span> },
    { value: "en", label: <span lang="en">{tLang("en")}</span> },
  ];

  async function setWorkspaceLocale(next: Locale) {
    if (!workspace.data || next === workspace.data.defaultLocale) return;
    const previous = workspace.data;
    setData("getWorkspace", undefined, (old) => (old ? { ...old, defaultLocale: next } : old));
    try {
      const ws = await update.mutateAsync({ body: { defaultLocale: next } });
      setData("getWorkspace", undefined, () => ws);
      void invalidate("listAuditLogs");
      toast.success(t("workspaceLanguageSaved"));
    } catch (error) {
      setData("getWorkspace", undefined, () => previous);
      toastError(t("workspaceLanguage"), error);
    }
  }

  const personal = (
    <Badge size="sm" tone="outline" icon={<UserRound />}>
      {t("personal")}
    </Badge>
  );
  const shared = (
    <Badge size="sm" tone="brand" icon={<Building2 />}>
      {t("workspace")}
    </Badge>
  );

  return (
    <Card>
      <CardHeader icon={<Languages />} title={t("heading")} description={t("description")} />
      <div className="flex flex-col divide-y divide-line-subtle border-t border-line">
        <PreferenceRow icon={<Building2 />} label={t("workspaceLanguage")} hint={t("workspaceLanguageHint")} scope={shared}>
          {workspace.data ? (
            canEdit ? (
              <SegmentedControl label={t("workspaceLanguage")} value={workspace.data.defaultLocale} onValueChange={(v) => void setWorkspaceLocale(v)} options={languageOptions} />
            ) : (
              <Badge>{tLang(workspace.data.defaultLocale)}</Badge>
            )
          ) : (
            <Skeleton className="h-9 w-40" shape="block" />
          )}
        </PreferenceRow>
        <PreferenceRow icon={<Languages />} label={t("yourLanguage")} hint={t("yourLanguageHint")} scope={personal}>
          <div className={pending ? "pointer-events-none opacity-60" : undefined}>
            <SegmentedControl label={t("yourLanguage")} value={locale} onValueChange={setLocale} options={languageOptions} />
          </div>
        </PreferenceRow>
        <PreferenceRow icon={<Palette />} label={t("theme")} hint={t("themeHint")} scope={personal}>
          <ThemeSegmented />
        </PreferenceRow>
      </div>
    </Card>
  );
}
