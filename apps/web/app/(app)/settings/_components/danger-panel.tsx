"use client";

import { DoorOpen, Lock, Trash2, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { useToastError } from "@/hooks/use-api-error";
import { WORKSPACE_COOKIE } from "@/lib/api";
import { useSession } from "@/lib/session";
import { deleteCurrentWorkspace, leaveCurrentWorkspace } from "./workspace-lifecycle-api";

function DangerRow({
  title,
  description,
  action,
  note,
}: {
  title: string;
  description: string;
  action: React.ReactNode;
  note?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 px-5 py-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex max-w-2xl flex-col gap-1">
        <span className="text-sm font-semibold text-fg">{title}</span>
        <span className="text-13 leading-relaxed text-fg-secondary">{description}</span>
        {note}
      </div>
      <div className="shrink-0">{action}</div>
    </div>
  );
}

export function DangerPanel() {
  const t = useTranslations("settings.danger");
  const tActions = useTranslations("common.actions");
  const toastError = useToastError();
  const { me, workspace, workspaceId, role, switchWorkspace } = useSession();
  const [dialog, setDialog] = React.useState<"delete" | "leave" | null>(null);
  const [confirmName, setConfirmName] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const name = workspace?.name ?? "";
  const isOwner = role === "owner";
  const isImpersonating = me.impersonation !== null;
  const nameMatches = confirmName.trim() === name.trim() && name.length > 0;

  async function goElsewhere() {
    const next = me.workspaces.find((w) => w.workspaceId !== workspaceId && w.status === "active") ?? me.workspaces.find((w) => w.workspaceId !== workspaceId);
    if (next) {
      await switchWorkspace(next.workspaceId);
      window.location.assign("/home");
    } else {
      document.cookie = `${WORKSPACE_COOKIE}=; path=/; max-age=0; samesite=lax`;
      window.location.assign("/onboarding");
    }
  }

  async function onDelete() {
    if (!nameMatches) return;
    setBusy(true);
    try {
      await deleteCurrentWorkspace(confirmName);
      toast.success(t("delete.deleted"));
      await goElsewhere();
    } catch (error) {
      toastError(t("delete.failed"), error);
      setBusy(false);
    }
  }

  async function onLeave() {
    setBusy(true);
    try {
      await leaveCurrentWorkspace();
      toast.success(t("leave.left"));
      await goElsewhere();
    } catch (error) {
      toastError(t("leave.failed"), error);
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-danger-subtle text-danger-text">
          <TriangleAlert className="size-4" />
        </span>
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold text-fg">{t("heading")}</h2>
          <p className="text-sm text-fg-secondary">{t("description")}</p>
        </div>
      </div>

      <Card className="divide-y divide-line overflow-hidden border-danger/30">
        {!isOwner ? (
          <DangerRow
            title={t("leave.title")}
            description={t("leave.description")}
            action={
              <Button variant="secondary" leftIcon={<DoorOpen />} disabled={isImpersonating} onClick={() => setDialog("leave")}>
                {t("leave.button")}
              </Button>
            }
          />
        ) : null}
        <DangerRow
          title={t("delete.title")}
          description={t("delete.description")}
          note={
            !isOwner ? (
              <span className="mt-1 flex items-center gap-1.5 text-xs text-fg-tertiary">
                <Lock className="size-3.5" aria-hidden />
                {t("delete.ownerOnly")}
              </span>
            ) : (
              <span className="mt-1 text-xs text-fg-tertiary">{t("leave.ownerCannot")}</span>
            )
          }
          action={
            <Button variant="danger" leftIcon={<Trash2 />} disabled={!isOwner || isImpersonating} onClick={() => setDialog("delete")}>
              {t("delete.button")}
            </Button>
          }
        />
      </Card>

      <Dialog
        open={dialog === "delete"}
        onOpenChange={(open) => {
          if (!open && !busy) {
            setDialog(null);
            setConfirmName("");
          }
        }}
      >
        <DialogContent size="sm">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void onDelete();
            }}
            className="flex min-h-0 flex-col"
          >
            <DialogHeader icon={<Trash2 className="text-danger-text" />}>
              <DialogTitle>{t("delete.dialogTitle", { name })}</DialogTitle>
              <DialogDescription>{t("delete.dialogDescription")}</DialogDescription>
            </DialogHeader>
            <DialogBody>
              <Field
                label={t.rich("delete.confirmLabel", { name, strong: (c) => <strong className="font-semibold">{c}</strong> })}
                error={confirmName.length > 0 && !nameMatches ? t("delete.mismatch") : undefined}
              >
                <Input autoFocus autoComplete="off" value={confirmName} onChange={(e) => setConfirmName(e.target.value)} placeholder={name} />
              </Field>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="secondary" disabled={busy} onClick={() => setDialog(null)}>
                {tActions("cancel")}
              </Button>
              <Button type="submit" variant="danger" loading={busy} disabled={!nameMatches}>
                {t("delete.confirm")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === "leave"} onOpenChange={(open) => (!open && !busy ? setDialog(null) : undefined)}>
        <DialogContent size="sm">
          <DialogHeader icon={<DoorOpen />}>
            <DialogTitle>{t("leave.dialogTitle", { name })}</DialogTitle>
            <DialogDescription>{t("leave.dialogDescription")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" disabled={busy} onClick={() => setDialog(null)}>
              {tActions("cancel")}
            </Button>
            <Button variant="danger" loading={busy} onClick={() => void onLeave()}>
              {t("leave.confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
