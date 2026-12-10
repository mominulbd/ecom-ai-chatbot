"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { LogIn, MailCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { AuthFooterLink, AuthHeading } from "@/components/auth/auth-card";
import { AuthDivider, GoogleButton } from "@/components/auth/google-button";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Input, PasswordInput } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { authClient, authErrorKey } from "@/lib/auth-client";
import { publicEnv } from "@/lib/env";
import { safeRedirectPath } from "@/lib/utils";

const LoginSchema = z.object({
  email: z.email("email"),
  password: z.string().min(1, "required").max(128, "passwordMax"),
  rememberMe: z.boolean(),
});
type LoginValues = z.infer<typeof LoginSchema>;

export function LoginForm({ next, notice, googleError }: { next?: string; notice?: "passwordReset" | "sessionExpired"; googleError?: boolean }) {
  const t = useTranslations("auth");
  const router = useRouter();
  const target = safeRedirectPath(next, "/home");
  const [formError, setFormError] = useState<string | null>(googleError ? t("googleError") : null);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);

  const form = useForm<LoginValues>({
    resolver: zodResolver(LoginSchema),
    defaultValues: { email: "", password: "", rememberMe: true },
  });
  const { errors, isSubmitting } = form.formState;
  const msg = (m?: string) => (m ? t(`validation.${m}` as "validation.required") : undefined);

  async function onSubmit(values: LoginValues) {
    setFormError(null);
    setUnverifiedEmail(null);
    const { error } = await authClient.signIn.email({
      email: values.email.trim().toLowerCase(),
      password: values.password,
      rememberMe: values.rememberMe,
    });
    if (error) {
      const key = authErrorKey(error, "login");
      if (key === "login.errors.unverified") setUnverifiedEmail(values.email);
      setFormError(t(key as "login.errors.generic"));
      return;
    }
    router.replace(target);
    router.refresh();
  }

  async function resendVerification() {
    if (!unverifiedEmail) return;
    setResending(true);
    const { error } = await authClient.sendVerificationEmail({
      email: unverifiedEmail,
      callbackURL: `${window.location.origin}/verify-email`,
    });
    setResending(false);
    if (error) toast.error(t("forgot.error"));
    else toast.success(t("signup.verify.resent"));
  }

  return (
    <>
      <AuthHeading title={t("login.title")} subtitle={t("login.subtitle")} />

      {notice ? (
        <Alert tone={notice === "passwordReset" ? "success" : "info"} className="mb-6">
          {t(`login.${notice}`)}
        </Alert>
      ) : null}

      {publicEnv.googleAuthEnabled ? (
        <div className="mb-6 flex flex-col gap-6">
          <GoogleButton callbackURL={target} />
          <AuthDivider label={t("or")} />
        </div>
      ) : null}

      <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="flex flex-col gap-5">
        {formError ? (
          <Alert
            tone="danger"
            action={
              unverifiedEmail ? (
                <Button size="sm" variant="secondary" loading={resending} leftIcon={<MailCheck />} onClick={resendVerification}>
                  {t("signup.verify.resend")}
                </Button>
              ) : undefined
            }
          >
            {formError}
          </Alert>
        ) : null}

        <Field label={t("fields.email")} error={msg(errors.email?.message)} required>
          <Input type="email" autoComplete="email" inputMode="email" placeholder={t("fields.emailPlaceholder")} size="lg" autoFocus {...form.register("email")} />
        </Field>

        <Field
          label={t("fields.password")}
          error={msg(errors.password?.message)}
          required
          labelAside={
            <Link href="/forgot-password" className="text-13 font-medium text-fg-link hover:underline">
              {t("login.forgot")}
            </Link>
          }
        >
          <PasswordInput autoComplete="current-password" size="lg" showLabel={t("fields.show")} hideLabel={t("fields.hide")} {...form.register("password")} />
        </Field>

        <Checkbox
          label={t("fields.remember")}
          checked={form.watch("rememberMe")}
          onCheckedChange={(v) => form.setValue("rememberMe", v === true)}
        />

        <Button type="submit" size="lg" block loading={isSubmitting} rightIcon={<LogIn />}>
          {t("login.submit")}
        </Button>
      </form>

      <AuthFooterLink>
        {t("login.noAccount")}{" "}
        <Link href={next ? `/signup?next=${encodeURIComponent(next)}` : "/signup"} className="font-semibold text-fg-link hover:underline">
          {t("login.signupLink")}
        </Link>
      </AuthFooterLink>
    </>
  );
}
