"use client";

import { BusinessType, normalizeBdPhone, type Workspace } from "@ecom/contracts";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Building2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { useErrorMessage } from "@/hooks/use-api-error";
import { useApiMutation, useInvalidate } from "@/lib/query";
import { useSession } from "@/lib/session";

const BusinessForm = z.object({
  name: z.string().trim().min(2, "nameMin").max(80, "nameMin"),
  businessType: z.string().refine((v) => BusinessType.safeParse(v).success, "typeRequired"),
  phone: z
    .string()
    .trim()
    .refine((v) => v === "" || /^01[3-9]\d{8}$/.test(normalizeBdPhone(v)), "phoneInvalid"),
  defaultLocale: z.enum(["bn", "en"]),
});
type BusinessValues = z.infer<typeof BusinessForm>;

/**
 * Step 1 — create the workspace (POST /workspaces) or, if one exists, update it (PATCH /workspaces/current).
 */
export function BusinessStep({
  existing,
  canEdit,
  onDone,
}: {
  /** Current workspace when editing; null to create a new one. */
  existing: Workspace | null;
  canEdit: boolean;
  onDone: (workspaceId: string) => void;
}) {
  const t = useTranslations("onboarding.business");
  const errorMessage = useErrorMessage();
  const invalidate = useInvalidate();
  const { switchWorkspace } = useSession();

  const form = useForm<BusinessValues>({
    resolver: zodResolver(BusinessForm),
    defaultValues: { name: "", businessType: "", phone: "", defaultLocale: "bn" },
  });

  useEffect(() => {
    if (existing) {
      form.reset({
        name: existing.name,
        businessType: existing.businessType ?? "",
        phone: existing.phone ?? "",
        defaultLocale: existing.defaultLocale,
      });
    }
  }, [existing, form]);

  const create = useApiMutation("createWorkspace");
  const update = useApiMutation("updateWorkspace");
  const { errors, isSubmitting } = form.formState;
  const msg = (m?: string) => (m ? t(m as "nameMin") : undefined);

  async function onSubmit(values: BusinessValues) {
    const businessType = BusinessType.parse(values.businessType);
    const phone = values.phone ? normalizeBdPhone(values.phone) : undefined;
    try {
      if (existing && canEdit) {
        const ws = await update.mutateAsync({
          body: { name: values.name, businessType, phone: phone ?? null, defaultLocale: values.defaultLocale },
        });
        toast.success(t("updated"));
        onDone(ws.id);
      } else if (existing) {
        onDone(existing.id);
      } else {
        const ws = await create.mutateAsync({ body: { name: values.name, businessType, phone, defaultLocale: values.defaultLocale } });
        await invalidate("me");
        // Makes the new workspace active (session state, API header, cookie, server preference).
        await switchWorkspace(ws.id);
        toast.success(t("created"));
        onDone(ws.id);
      }
    } catch (error) {
      toast.error(t("error"), { description: errorMessage(error) });
    }
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="flex flex-col gap-6">
      <div className="flex items-start gap-4">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-brand-subtle text-brand-text">
          <Building2 className="size-6" />
        </span>
        <div className="flex flex-col gap-1">
          <h2 className="text-xl font-semibold">{t("heading")}</h2>
          <p className="text-sm text-fg-secondary">{t("description")}</p>
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t("name")} hint={t("nameHint")} error={msg(errors.name?.message)} required className="sm:col-span-2">
          <Input size="lg" placeholder={t("namePlaceholder")} autoFocus disabled={Boolean(existing) && !canEdit} {...form.register("name")} />
        </Field>

        <Field label={t("type")} error={msg(errors.businessType?.message)} required>
          {(ids) => (
            <Controller
              control={form.control}
              name="businessType"
              render={({ field }) => (
                <Select value={field.value || undefined} onValueChange={field.onChange} disabled={Boolean(existing) && !canEdit}>
                  <SelectTrigger {...ids} className="h-11">
                    <SelectValue placeholder={t("typePlaceholder")} />
                  </SelectTrigger>
                  <SelectContent>
                    {BusinessType.options.map((bt) => (
                      <SelectItem key={bt} value={bt}>
                        {t(`types.${bt}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          )}
        </Field>

        <Field label={t("phone")} hint={t("phoneHint")} error={msg(errors.phone?.message)}>
          <Input
            size="lg"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            prefix="+88"
            placeholder={t("phonePlaceholder")}
            className="font-mono"
            disabled={Boolean(existing) && !canEdit}
            {...form.register("phone")}
          />
        </Field>

        <div className="flex flex-col gap-2 sm:col-span-2">
          <span className="text-13 font-medium">{t("language")}</span>
          <Controller
            control={form.control}
            name="defaultLocale"
            render={({ field }) => (
              <SegmentedControl
                label={t("language")}
                value={field.value}
                onValueChange={field.onChange}
                options={[
                  { value: "bn", label: <span lang="bn">{t("languageBn")}</span> },
                  { value: "en", label: <span lang="en">{t("languageEn")}</span> },
                ]}
              />
            )}
          />
        </div>
      </div>

      <div className="flex justify-end border-t border-line pt-5">
        <Button type="submit" size="lg" loading={isSubmitting} rightIcon={<ArrowRight className="rtl:rotate-180" />}>
          {t("submit")}
        </Button>
      </div>
    </form>
  );
}
