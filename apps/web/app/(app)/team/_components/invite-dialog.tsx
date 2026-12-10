"use client";

import type { Invitation } from "@ecom/contracts";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Copy, Mail, MailCheck, ShieldCheck, UserRound } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { useErrorMessage } from "@/hooks/use-api-error";
import { ApiError } from "@/lib/api-error";
import { useApiMutation, useInvalidate } from "@/lib/query";
import { cn } from "@/lib/utils";
import { copyText, inviteUrl } from "./team-shared";

const InviteForm = z.object({
  email: z.email("emailInvalid"),
  role: z.enum(["admin", "agent"]),
});
type InviteValues = z.infer<typeof InviteForm>;

const ROLE_OPTIONS = [
  { value: "agent", icon: UserRound },
  { value: "admin", icon: ShieldCheck },
] as const;

function inviteErrorKey(error: unknown): "alreadyMember" | "memberLimit" | "tooMany" | "emailFailed" | null {
  if (!(error instanceof ApiError)) return null;
  const reason = typeof error.details?.reason === "string" ? error.details.reason : null;
  if (reason === "already_member") return "alreadyMember";
  if (reason === "member_limit") return "memberLimit";
  if (reason === "email_failed") return "emailFailed";
  if (error.code === "RATE_LIMITED") return "tooMany";
  return null;
}

export function InviteDialog({ open, onOpenChange, onInvited }: { open: boolean; onOpenChange: (open: boolean) => void; onInvited?: () => void }) {
  const t = useTranslations("team.invite");
  const tActions = useTranslations("common.actions");
  const errorMessage = useErrorMessage();
  const invalidate = useInvalidate();
  const create = useApiMutation("createInvitation");
  const [sent, setSent] = React.useState<Invitation | null>(null);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);

  const form = useForm<InviteValues>({ resolver: zodResolver(InviteForm), defaultValues: { email: "", role: "agent" } });
  const { errors, isSubmitting } = form.formState;

  React.useEffect(() => {
    if (!open) {
      // Reset after the close animation.
      const id = window.setTimeout(() => {
        setSent(null);
        setServerError(null);
        setCopied(false);
        form.reset({ email: "", role: "agent" });
      }, 200);
      return () => window.clearTimeout(id);
    }
    return undefined;
  }, [open, form]);

  async function onSubmit(values: InviteValues) {
    setServerError(null);
    try {
      const invitation = await create.mutateAsync({ body: { email: values.email.trim(), role: values.role } });
      await invalidate("listInvitations", "listAuditLogs");
      setSent(invitation);
      toast.success(t("sent", { email: invitation.email }));
      onInvited?.();
    } catch (error) {
      const key = inviteErrorKey(error);
      if (key === "emailFailed") void invalidate("listInvitations");
      if (key === "alreadyMember") form.setError("email", { message: "errors.alreadyMember" });
      else setServerError(key ? t(`errors.${key}`) : `${t("errors.generic")}. ${errorMessage(error)}`);
    }
  }

  async function onCopy() {
    if (!sent) return;
    if (await copyText(inviteUrl(sent.id))) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  }

  const emailError = errors.email?.message;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md" closeLabel={tActions("close")}>
        {sent ? (
          <>
            <DialogHeader icon={<MailCheck />}>
              <DialogTitle>{t("sentTitle")}</DialogTitle>
              <DialogDescription>{t("sentDescription", { email: sent.email })}</DialogDescription>
            </DialogHeader>
            <DialogBody>
              <div className="flex items-center gap-2 rounded-lg border border-line bg-subtle p-2 ps-3">
                <span className="min-w-0 flex-1 truncate font-mono text-13 text-fg-secondary" dir="ltr">
                  {inviteUrl(sent.id)}
                </span>
                <Button size="sm" variant="secondary" leftIcon={copied ? <Check /> : <Copy />} onClick={() => void onCopy()}>
                  {copied ? tActions("copied") : tActions("copy")}
                </Button>
              </div>
            </DialogBody>
            <DialogFooter>
              <Button
                variant="secondary"
                onClick={() => {
                  setSent(null);
                  form.reset({ email: "", role: form.getValues("role") });
                }}
              >
                {t("inviteAnother")}
              </Button>
              <Button onClick={() => onOpenChange(false)}>{tActions("done")}</Button>
            </DialogFooter>
          </>
        ) : (
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="flex min-h-0 flex-col">
            <DialogHeader icon={<Mail />}>
              <DialogTitle>{t("title")}</DialogTitle>
              <DialogDescription>{t("description")}</DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-5">
              {serverError ? <Alert tone="danger">{serverError}</Alert> : null}
              <Field label={t("email")} error={emailError ? t(emailError as "emailInvalid") : undefined} required>
                <Input type="email" inputMode="email" autoComplete="off" autoFocus dir="ltr" placeholder={t("emailPlaceholder")} {...form.register("email")} />
              </Field>

              <fieldset className="flex flex-col gap-2">
                <legend className="mb-2 text-13 font-medium text-fg">{t("role")}</legend>
                <Controller
                  control={form.control}
                  name="role"
                  render={({ field }) => (
                    <div role="radiogroup" aria-label={t("role")} className="grid gap-3 sm:grid-cols-2">
                      {ROLE_OPTIONS.map(({ value, icon: Icon }) => {
                        const active = field.value === value;
                        return (
                          <button
                            key={value}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => field.onChange(value)}
                            className={cn(
                              "group relative flex flex-col gap-2 rounded-xl border p-4 text-start transition-[border-color,background-color,box-shadow]",
                              "focus-visible:shadow-focus focus-visible:outline-none",
                              active ? "border-brand bg-brand-subtle/60 shadow-xs" : "border-line bg-surface hover:border-line-hover hover:bg-hover",
                            )}
                          >
                            <span className="flex items-center gap-2">
                              <span
                                className={cn(
                                  "flex size-8 items-center justify-center rounded-lg [&_svg]:size-4",
                                  active ? "bg-brand text-fg-on-brand" : "bg-muted text-fg-secondary",
                                )}
                              >
                                <Icon />
                              </span>
                              <span className="font-semibold text-fg">{t(`roles.${value}.title`)}</span>
                              <span
                                className={cn(
                                  "ms-auto flex size-4 items-center justify-center rounded-full border",
                                  active ? "border-brand bg-brand text-fg-on-brand" : "border-control",
                                )}
                                aria-hidden
                              >
                                {active ? <Check className="size-3" /> : null}
                              </span>
                            </span>
                            <span className="text-13 leading-relaxed text-fg-secondary">{t(`roles.${value}.description`)}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                />
              </fieldset>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
                {tActions("cancel")}
              </Button>
              <Button type="submit" loading={isSubmitting} leftIcon={<Mail />}>
                {t("send")}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
