"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, KeyRound, MailCheck } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { AuthHeading } from "@/components/auth/auth-card";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";

const ForgotSchema = z.object({ email: z.email("email") });

export function ForgotForm() {
  const t = useTranslations("auth");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<z.infer<typeof ForgotSchema>>({ resolver: zodResolver(ForgotSchema), defaultValues: { email: "" } });
  const { errors, isSubmitting } = form.formState;

  async function onSubmit({ email }: z.infer<typeof ForgotSchema>) {
    setFormError(null);
    const normalized = email.trim().toLowerCase();
    const { error } = await authClient.requestPasswordReset({
      email: normalized,
      redirectTo: `${window.location.origin}/reset-password`,
    });
    // Do not reveal whether the account exists: only transport/rate-limit errors are surfaced.
    if (error && (error.status === 429 || error.status >= 500)) {
      setFormError(t("forgot.error"));
      return;
    }
    setSentTo(normalized);
  }

  if (sentTo) {
    return (
      <div className="flex flex-col">
        <AuthHeading icon={<MailCheck />} title={t("forgot.sentTitle")} subtitle={t("forgot.sentDescription", { email: sentTo })} />
        <Link href="/login" className="inline-flex items-center gap-2 text-sm font-medium text-fg-link hover:underline">
          <ArrowLeft className="size-4 rtl:rotate-180" />
          {t("forgot.back")}
        </Link>
      </div>
    );
  }

  return (
    <>
      <AuthHeading icon={<KeyRound />} title={t("forgot.title")} subtitle={t("forgot.subtitle")} />
      <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="flex flex-col gap-5">
        {formError ? <Alert tone="danger">{formError}</Alert> : null}
        <Field label={t("fields.email")} error={errors.email ? t("validation.email") : undefined} required>
          <Input type="email" autoComplete="email" inputMode="email" placeholder={t("fields.emailPlaceholder")} size="lg" autoFocus {...form.register("email")} />
        </Field>
        <Button type="submit" size="lg" block loading={isSubmitting}>
          {t("forgot.submit")}
        </Button>
        <Link href="/login" className="inline-flex items-center justify-center gap-2 text-sm font-medium text-fg-secondary hover:text-fg">
          <ArrowLeft className="size-4 rtl:rotate-180" />
          {t("forgot.back")}
        </Link>
      </form>
    </>
  );
}
