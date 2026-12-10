"use client";

import type { InvitationPreview } from "@ecom/contracts";
import { Ban, CheckCircle2, Clock, LogOut, Mail, ShieldCheck, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { AuthHeading } from "@/components/auth/auth-card";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { useErrorMessage } from "@/hooks/use-api-error";
import { useFormat } from "@/hooks/use-format";
import { WORKSPACE_COOKIE, api } from "@/lib/api";
import { signOutAndRedirect } from "@/lib/auth-client";

export function InviteAccept({
  preview,
  currentEmail,
}: {
  preview: InvitationPreview;
  currentEmail: string | null;
}) {
  const t = useTranslations("auth.invite");
  const tr = useTranslations("common.roles");
  const fmt = useFormat();
  const router = useRouter();
  const errorMessage = useErrorMessage();
  const [accepting, setAccepting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const here = `/invite/${preview.id}`;
  const expired = preview.status === "expired" || (preview.status === "pending" && new Date(preview.expiresAt).getTime() < Date.now());
  const role = tr(preview.role);
  const emailMatches = currentEmail !== null && currentEmail.toLowerCase() === preview.email.toLowerCase();

  if (preview.status === "accepted") {
    return (
      <div className="flex flex-col">
        <AuthHeading icon={<CheckCircle2 />} title={t("acceptedTitle")} subtitle={t("accepted")} />
        <Link href="/home" className={buttonVariants({ size: "lg", block: true })}>
          {t("goToApp")}
        </Link>
      </div>
    );
  }
  if (preview.status === "canceled" || preview.status === "rejected") {
    return <AuthHeading icon={<Ban />} title={t("canceledTitle")} subtitle={t("canceled")} />;
  }
  if (expired) {
    return <AuthHeading icon={<Clock />} title={t("expiredTitle")} subtitle={t("expired")} />;
  }

  async function accept() {
    setAccepting(true);
    setError(null);
    try {
      const res = await api.call("acceptInvitation", { params: { id: preview.id } });
      document.cookie = `${WORKSPACE_COOKIE}=${res.workspaceId}; path=/; max-age=31536000; samesite=lax`;
      toast.success(t("success", { workspace: preview.workspaceName }));
      router.replace("/home");
      router.refresh();
    } catch (e) {
      setError(errorMessage(e));
      setAccepting(false);
    }
  }

  return (
    <div className="flex flex-col">
      <AuthHeading
        icon={<Users />}
        title={t("title", { workspace: preview.workspaceName })}
        subtitle={preview.inviterName ? t("subtitle", { inviter: preview.inviterName, role }) : t("subtitleNoInviter", { role })}
      />

      <div className="mb-6 flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 shadow-xs">
        <div className="flex items-center gap-3">
          <Avatar name={preview.workspaceName} shape="square" size="md" />
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="truncate font-semibold">{preview.workspaceName}</span>
            <span className="text-xs text-fg-tertiary">{t("expires", { date: fmt.date(preview.expiresAt) })}</span>
          </div>
          <Badge tone="brand" icon={<ShieldCheck />}>
            {role}
          </Badge>
        </div>
        <div className="flex items-center gap-2 rounded-lg bg-subtle px-3 py-2 text-13">
          <Mail className="size-4 text-fg-tertiary" />
          <span className="text-fg-secondary">{t("invitedEmail")}:</span>
          <span className="truncate font-medium">{preview.email}</span>
        </div>
      </div>

      {error ? (
        <Alert tone="danger" className="mb-4">
          {error}
        </Alert>
      ) : null}

      {currentEmail === null ? (
        <div className="flex flex-col gap-3">
          <Link href={`/login?next=${encodeURIComponent(here)}`} className={buttonVariants({ size: "lg", block: true })}>
            {t("signInToAccept")}
          </Link>
          <Link
            href={`/signup?next=${encodeURIComponent(here)}&email=${encodeURIComponent(preview.email)}`}
            className={buttonVariants({ variant: "secondary", size: "lg", block: true })}
          >
            <UserPlus className="size-5" />
            {t("createAccount")}
          </Link>
        </div>
      ) : emailMatches ? (
        <Button size="lg" block loading={accepting} onClick={accept} leftIcon={<CheckCircle2 />}>
          {t("accept")}
        </Button>
      ) : (
        <div className="flex flex-col gap-4">
          <Alert tone="warning" title={t("wrongAccountTitle")}>
            {t("wrongAccount", { current: currentEmail, email: preview.email })}
          </Alert>
          <Button variant="secondary" size="lg" block leftIcon={<LogOut />} onClick={() => signOutAndRedirect(`/login?next=${encodeURIComponent(here)}`)}>
            {t("switchAccount")}
          </Button>
        </div>
      )}
    </div>
  );
}
