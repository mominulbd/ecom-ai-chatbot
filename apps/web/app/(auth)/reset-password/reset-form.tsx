"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { LinkIcon, LockKeyhole } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { AuthHeading } from "@/components/auth/auth-card";
import { PasswordStrength } from "@/components/auth/password-strength";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { PasswordInput } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";

const ResetSchema = z
  .object({
    password: z.string().min(8, "passwordMin").max(128, "passwordMax"),
    confirm: z.string().min(1, "required"),
  })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "mismatch" });
type ResetValues = z.infer<typeof ResetSchema>;

export function ResetForm({ token }: { token: string | null }) {
  const t = useTranslations("auth");
  const router = useRouter();
  const [invalid, setInvalid] = useState(token === null);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ResetValues>({ resolver: zodResolver(ResetSchema), defaultValues: { password: "", confirm: "" } });
  const { errors, isSubmitting } = form.formState;
  const msg = (m?: string) => (m ? t(`validation.${m}` as "validation.required") : undefined);

  if (invalid || !token) {
    return (
      <div className="flex flex-col">
        <AuthHeading icon={<LinkIcon />} title={t("reset.invalidTitle")} subtitle={t("reset.invalidDescription")} />
        <Link href="/forgot-password" className={buttonVariants({ size: "lg", block: true })}>
          {t("reset.requestNew")}
        </Link>
      </div>
    );
  }

  async function onSubmit(values: ResetValues) {
    setFormError(null);
    const { error } = await authClient.resetPassword({ newPassword: values.password, token: token ?? "" });
    if (error) {
      if ((error.code ?? "").toUpperCase().includes("TOKEN")) setInvalid(true);
      else setFormError(t("reset.error"));
      return;
    }
    router.replace("/login?reset=1");
  }

  return (
    <>
      <AuthHeading icon={<LockKeyhole />} title={t("reset.title")} subtitle={t("reset.subtitle")} />
      <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="flex flex-col gap-5">
        {formError ? <Alert tone="danger">{formError}</Alert> : null}
        <div className="flex flex-col gap-2">
          <Field label={t("fields.newPassword")} error={msg(errors.password?.message)} required>
            <PasswordInput autoComplete="new-password" size="lg" autoFocus showLabel={t("fields.show")} hideLabel={t("fields.hide")} {...form.register("password")} />
          </Field>
          <PasswordStrength password={form.watch("password")} />
        </div>
        <Field label={t("fields.confirmPassword")} error={msg(errors.confirm?.message)} required>
          <PasswordInput autoComplete="new-password" size="lg" showLabel={t("fields.show")} hideLabel={t("fields.hide")} {...form.register("confirm")} />
        </Field>
        <Button type="submit" size="lg" block loading={isSubmitting}>
          {t("reset.submit")}
        </Button>
      </form>
    </>
  );
}
