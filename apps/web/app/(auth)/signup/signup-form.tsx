"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, MailCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { AuthFooterLink, AuthHeading } from "@/components/auth/auth-card";
import { AuthDivider, GoogleButton } from "@/components/auth/google-button";
import { PasswordStrength } from "@/components/auth/password-strength";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, PasswordInput } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { useFormat } from "@/hooks/use-format";
import { authClient, authErrorKey } from "@/lib/auth-client";
import { publicEnv } from "@/lib/env";
import { safeRedirectPath } from "@/lib/utils";

const SignupSchema = z.object({
  name: z.string().trim().min(2, "nameMin").max(120, "nameMin"),
  email: z.email("email"),
  password: z.string().min(8, "passwordMin").max(128, "passwordMax"),
});
type SignupValues = z.infer<typeof SignupSchema>;

export function SignupForm({ next, defaultEmail }: { next?: string; defaultEmail?: string }) {
  const t = useTranslations("auth");
  const fmt = useFormat();
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  // After sign-up: invitations go back to their accept page; everyone else starts onboarding.
  const target = safeRedirectPath(next, "/onboarding");

  const form = useForm<SignupValues>({
    resolver: zodResolver(SignupSchema),
    defaultValues: { name: "", email: defaultEmail ?? "", password: "" },
  });
  const { errors, isSubmitting } = form.formState;
  const msg = (m?: string) => (m ? t(`validation.${m}` as "validation.required") : undefined);
  const password = form.watch("password");

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  async function onSubmit(values: SignupValues) {
    setFormError(null);
    const email = values.email.trim().toLowerCase();
    const { data, error } = await authClient.signUp.email({
      name: values.name.trim(),
      email,
      password: values.password,
      callbackURL: `${window.location.origin}/verify-email?next=${encodeURIComponent(target)}`,
    });
    if (error) {
      setFormError(t(authErrorKey(error, "signup") as "signup.errors.generic"));
      return;
    }
    // Email verification required → no session token yet.
    if (!data?.token) {
      setSentTo(email);
      setCooldown(30);
      return;
    }
    router.replace(target);
    router.refresh();
  }

  async function resend() {
    if (!sentTo) return;
    const { error } = await authClient.sendVerificationEmail({ email: sentTo, callbackURL: `${window.location.origin}/verify-email` });
    if (error) toast.error(t("forgot.error"));
    else {
      toast.success(t("signup.verify.resent"));
      setCooldown(30);
    }
  }

  if (sentTo) {
    return (
      <div className="flex flex-col">
        <AuthHeading icon={<MailCheck />} title={t("signup.verify.title")} subtitle={t("signup.verify.description", { email: sentTo })} />
        <Alert tone="info">{t("signup.verify.hint")}</Alert>
        <div className="mt-6 flex flex-col gap-3">
          <Button variant="secondary" size="lg" block disabled={cooldown > 0} onClick={resend}>
            {cooldown > 0 ? t("signup.verify.resendIn", { seconds: fmt.digits(cooldown) }) : t("signup.verify.resend")}
          </Button>
          <Link href="/login" className="text-center text-sm font-medium text-fg-link hover:underline">
            {t("signup.verify.back")}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <>
      <AuthHeading title={t("signup.title")} subtitle={t("signup.subtitle")} />

      {publicEnv.googleAuthEnabled ? (
        <div className="mb-6 flex flex-col gap-6">
          <GoogleButton callbackURL={target} newUserCallbackURL={target} />
          <AuthDivider label={t("or")} />
        </div>
      ) : null}

      <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="flex flex-col gap-5">
        {formError ? <Alert tone="danger">{formError}</Alert> : null}

        <Field label={t("fields.name")} error={msg(errors.name?.message)} required>
          <Input autoComplete="name" placeholder={t("fields.namePlaceholder")} size="lg" autoFocus {...form.register("name")} />
        </Field>

        <Field label={t("fields.email")} error={msg(errors.email?.message)} required>
          <Input type="email" autoComplete="email" inputMode="email" placeholder={t("fields.emailPlaceholder")} size="lg" {...form.register("email")} />
        </Field>

        <div className="flex flex-col gap-2">
          <Field label={t("fields.password")} error={msg(errors.password?.message)} required>
            <PasswordInput
              autoComplete="new-password"
              placeholder={t("fields.passwordPlaceholder")}
              size="lg"
              showLabel={t("fields.show")}
              hideLabel={t("fields.hide")}
              {...form.register("password")}
            />
          </Field>
          <PasswordStrength password={password} />
        </div>

        <Button type="submit" size="lg" block loading={isSubmitting} rightIcon={<ArrowRight className="rtl:rotate-180" />}>
          {t("signup.submit")}
        </Button>

        <p className="text-center text-xs text-fg-tertiary">
          {t.rich("signup.terms", {
            terms: (chunks) => (
              <Link href="/terms" className="font-medium text-fg-secondary underline underline-offset-2 hover:text-fg">
                {chunks}
              </Link>
            ),
            privacy: (chunks) => (
              <Link href="/privacy" className="font-medium text-fg-secondary underline underline-offset-2 hover:text-fg">
                {chunks}
              </Link>
            ),
          })}
        </p>
      </form>

      <AuthFooterLink>
        {t("signup.haveAccount")}{" "}
        <Link href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"} className="font-semibold text-fg-link hover:underline">
          {t("signup.loginLink")}
        </Link>
      </AuthFooterLink>
    </>
  );
}
