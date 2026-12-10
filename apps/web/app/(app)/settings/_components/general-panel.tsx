"use client";

import { BusinessType, normalizeBdPhone, type UpdateWorkspaceBody, type Workspace } from "@ecom/contracts";
import { zodResolver } from "@hookform/resolvers/zod";
import { Briefcase, Building2, Clock, Fingerprint, ImageUp, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton, SkeletonText } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { useToastError } from "@/hooks/use-api-error";
import { useFormat } from "@/hooks/use-format";
import { api } from "@/lib/api";
import { useApiMutation, useApiQuery, useInvalidate, useSetApiData } from "@/lib/query";
import { useSession } from "@/lib/session";

const ProfileForm = z.object({
  name: z.string().trim().min(2, "nameMin").max(80, "nameMin"),
  businessType: z.string().refine((v) => BusinessType.safeParse(v).success, "typeRequired"),
  phone: z
    .string()
    .trim()
    .refine((v) => v === "" || /^01[3-9]\d{8}$/.test(normalizeBdPhone(v)), "phoneInvalid"),
});
type ProfileValues = z.infer<typeof ProfileForm>;

const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"];
const LOGO_MAX_BYTES = 2 * 1024 * 1024;

function toValues(ws: Workspace): ProfileValues {
  return { name: ws.name, businessType: ws.businessType ?? "", phone: ws.phone ?? "" };
}

export function GeneralPanel() {
  const t = useTranslations("settings");
  const { can } = useSession();
  const canEdit = can("owner", "admin");
  const workspace = useApiQuery("getWorkspace");

  if (workspace.isError) return <ErrorState error={workspace.error} onRetry={() => void workspace.refetch()} retrying={workspace.isFetching} />;

  if (workspace.isPending) {
    return (
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]" aria-busy>
        <Card className="p-6">
          <div className="flex items-center gap-4">
            <Skeleton shape="block" className="size-16 rounded-xl" />
            <SkeletonText lines={2} className="flex-1" />
          </div>
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-10" shape="block" />
            ))}
          </div>
        </Card>
        <Skeleton className="h-64" shape="block" />
      </div>
    );
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex flex-col gap-6">
        {!canEdit ? <Alert tone="info">{t("general.readOnly")}</Alert> : null}
        <ProfileCard workspace={workspace.data} canEdit={canEdit} />
      </div>
      <WorkspaceFacts workspace={workspace.data} />
    </div>
  );
}

function ProfileCard({ workspace, canEdit }: { workspace: Workspace; canEdit: boolean }) {
  const t = useTranslations("settings");
  const invalidate = useInvalidate();
  const setData = useSetApiData();
  const toastError = useToastError();
  const update = useApiMutation("updateWorkspace");

  const form = useForm<ProfileValues>({ resolver: zodResolver(ProfileForm), defaultValues: toValues(workspace) });
  const { errors, isDirty, isSubmitting, dirtyFields } = form.formState;

  // Keep the form in sync when the workspace changes elsewhere (another tab, realtime refetch) and nothing is being edited.
  React.useEffect(() => {
    if (!form.formState.isDirty) form.reset(toValues(workspace));
  }, [workspace, form]);

  const msg = (key?: string) => (key ? t(key === "nameMin" ? "general.nameMin" : (`business.${key}` as "business.typeRequired")) : undefined);

  async function onSubmit(values: ProfileValues) {
    const body: UpdateWorkspaceBody = {};
    if (dirtyFields.name) body.name = values.name.trim();
    if (dirtyFields.businessType) body.businessType = BusinessType.parse(values.businessType);
    if (dirtyFields.phone) body.phone = values.phone ? normalizeBdPhone(values.phone) : null;
    try {
      const ws = await update.mutateAsync({ body });
      setData("getWorkspace", undefined, () => ws);
      form.reset(toValues(ws));
      await invalidate("me", "listAuditLogs");
      toast.success(t("form.saved"));
    } catch (error) {
      toastError(t("form.saveFailed"), error);
    }
  }

  return (
    <Card>
      <CardHeader icon={<Building2 />} title={t("general.heading")} description={t("general.description")} />
      <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
        <CardContent className="flex flex-col gap-6">
          <LogoField workspace={workspace} canEdit={canEdit} />
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label={t("general.name")} error={msg(errors.name?.message)} required className="sm:col-span-2">
              <Input placeholder={t("general.namePlaceholder")} disabled={!canEdit} {...form.register("name")} />
            </Field>
            <Field label={t("business.type")} error={msg(errors.businessType?.message)} required>
              {(ids) => (
                <Controller
                  control={form.control}
                  name="businessType"
                  render={({ field }) => (
                    <Select value={field.value || undefined} onValueChange={(v) => field.onChange(v)} disabled={!canEdit}>
                      <SelectTrigger {...ids} leadingIcon={<Briefcase />}>
                        <SelectValue placeholder={t("business.typePlaceholder")} />
                      </SelectTrigger>
                      <SelectContent>
                        {BusinessType.options.map((bt) => (
                          <SelectItem key={bt} value={bt}>
                            {t(`business.types.${bt}`)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              )}
            </Field>
            <Field label={t("business.phone")} hint={t("business.phoneHint")} error={msg(errors.phone?.message)}>
              <Input
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                prefix="+88"
                dir="ltr"
                className="font-mono"
                placeholder={t("business.phonePlaceholder")}
                disabled={!canEdit}
                {...form.register("phone")}
              />
            </Field>
          </div>
        </CardContent>
        {canEdit ? (
          <CardFooter className="flex items-center justify-between gap-3">
            <span className="text-13 text-fg-tertiary" aria-live="polite">
              {isDirty ? t("form.unsaved") : null}
            </span>
            <div className="flex gap-2">
              <Button type="button" variant="ghost" disabled={!isDirty || isSubmitting} onClick={() => form.reset(toValues(workspace))}>
                {t("form.discard")}
              </Button>
              <Button type="submit" loading={isSubmitting} disabled={!isDirty}>
                {t("form.save")}
              </Button>
            </div>
          </CardFooter>
        ) : null}
      </form>
    </Card>
  );
}

function LogoField({ workspace, canEdit }: { workspace: Workspace; canEdit: boolean }) {
  const t = useTranslations("settings.general");
  const invalidate = useInvalidate();
  const setData = useSetApiData();
  const toastError = useToastError();
  const update = useApiMutation("updateWorkspace");
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [busy, setBusy] = React.useState(false);

  async function upload(file: File) {
    if (!LOGO_TYPES.includes(file.type) || file.size > LOGO_MAX_BYTES) {
      toast.error(t("logoInvalid"));
      return;
    }
    setBusy(true);
    try {
      const target = await api.call("createUpload", {
        body: { fileName: file.name, contentType: file.type, sizeBytes: file.size, purpose: "workspace_logo" },
      });
      const put = await fetch(target.uploadUrl, { method: target.method, headers: target.headers, body: file });
      if (!put.ok) throw new Error(`Upload failed with ${put.status}`);
      await api.call("completeUpload", { params: { mediaId: target.mediaAssetId } });
      const ws = await update.mutateAsync({ body: { logoMediaId: target.mediaAssetId } });
      setData("getWorkspace", undefined, () => ws);
      await invalidate("me", "listAuditLogs");
      toast.success(t("logoUpdated"));
    } catch (error) {
      toastError(t("logoFailed"), error);
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function removeLogo() {
    setBusy(true);
    try {
      const ws = await update.mutateAsync({ body: { logoMediaId: null } });
      setData("getWorkspace", undefined, () => ws);
      await invalidate("me", "listAuditLogs");
      toast.success(t("logoRemoved"));
    } catch (error) {
      toastError(t("logoFailed"), error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-line bg-subtle p-4 sm:flex-row sm:items-center">
      <div className="relative">
        <Avatar name={workspace.name} src={workspace.logoUrl} size="xl" shape="square" />
        {busy ? <div className="absolute inset-0 animate-pulse rounded-xl bg-surface/60" aria-hidden /> : null}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-sm font-medium text-fg">{t("logo")}</span>
        <span className="text-13 text-fg-tertiary">{t("logoHint")}</span>
      </div>
      {canEdit ? (
        <div className="flex gap-2">
          <input
            ref={inputRef}
            type="file"
            accept={LOGO_TYPES.join(",")}
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void upload(file);
            }}
          />
          <Button type="button" variant="secondary" size="sm" leftIcon={<ImageUp />} loading={busy} onClick={() => inputRef.current?.click()}>
            {workspace.logoUrl ? t("changeLogo") : t("uploadLogo")}
          </Button>
          {workspace.logoUrl ? (
            <Button type="button" variant="danger-ghost" size="sm" leftIcon={<Trash2 />} disabled={busy} onClick={() => void removeLogo()}>
              {t("removeLogo")}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function WorkspaceFacts({ workspace }: { workspace: Workspace }) {
  const t = useTranslations("settings.general");
  const fmt = useFormat();
  const rows = [
    { icon: <Fingerprint />, label: t("slug"), value: <span className="font-mono text-13" dir="ltr">{workspace.slug}</span>, hint: t("slugHint") },
    { icon: <Clock />, label: t("timezone"), value: <span className="text-13">{t("timezoneValue")}</span>, hint: t("timezoneHint") },
  ];
  return (
    <Card tint="brand" className="overflow-hidden">
      <div className="flex flex-col gap-1 border-b border-line px-5 py-4">
        <span className="truncate text-base font-semibold text-fg">{workspace.name}</span>
        <span className="text-13 text-fg-secondary">{t("createdOn", { date: fmt.date(workspace.createdAt) })}</span>
      </div>
      <dl className="flex flex-col divide-y divide-line-subtle">
        {rows.map((r) => (
          <div key={r.label} className="flex gap-3 px-5 py-4">
            <span className="mt-0.5 text-fg-tertiary [&_svg]:size-4">{r.icon}</span>
            <div className="flex min-w-0 flex-col gap-1">
              <dt className="text-xs font-medium uppercase tracking-wide text-fg-tertiary">{r.label}</dt>
              <dd className="text-fg">{r.value}</dd>
              <dd className="text-xs text-fg-tertiary">{r.hint}</dd>
            </div>
          </div>
        ))}
      </dl>
    </Card>
  );
}
