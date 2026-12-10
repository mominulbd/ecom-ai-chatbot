"use client";

import type { StartImpersonationBody } from "@ecom/contracts";
import { Eye, PencilLine, ShieldAlert } from "lucide-react";
import * as React from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Textarea } from "@/components/ui/textarea";
import { useErrorMessage } from "@/hooks/use-api-error";
import { WORKSPACE_COOKIE } from "@/lib/api";
import { useApiMutation, useApiQuery, useInvalidate } from "@/lib/query";

type Mode = StartImpersonationBody["mode"];
type Duration = "15" | "30" | "60";

/**
 * Start a support impersonation session: mandatory reason, optional ticket, read-only by default
 * (write needs super_admin), 15/30/60 minutes. On success the admin is sent into the tenant's app with the
 * red support banner; every request is audited and visible to the tenant.
 */
export function ImpersonateDialog({
  open,
  onOpenChange,
  workspaceId,
  workspaceName,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string;
  workspaceName: string;
}) {
  const me = useApiQuery("me", undefined, { staleTime: 5 * 60_000, enabled: open });
  const isSuper = me.data?.platform?.role === "super_admin";
  const errorMessage = useErrorMessage();
  const invalidate = useInvalidate();
  const [reason, setReason] = React.useState("");
  const [ticketRef, setTicketRef] = React.useState("");
  const [mode, setMode] = React.useState<Mode>("read_only");
  const [duration, setDuration] = React.useState<Duration>("30");
  const [touched, setTouched] = React.useState(false);

  React.useEffect(() => {
    if (!open) {
      setReason("");
      setTicketRef("");
      setMode("read_only");
      setDuration("30");
      setTouched(false);
    }
  }, [open]);

  const start = useApiMutation("adminStartImpersonation", {
    onSuccess: async (session) => {
      await invalidate("adminActiveImpersonations", "me");
      document.cookie = `${WORKSPACE_COOKIE}=${session.workspaceId}; path=/; max-age=31536000; samesite=lax`;
      window.location.assign("/home");
    },
  });

  const reasonError = touched && reason.trim().length < 5 ? "Reason is required (at least 5 characters)." : undefined;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (reason.trim().length < 5) return;
    start.mutate({
      params: { workspaceId },
      body: {
        reason: reason.trim(),
        ticketRef: ticketRef.trim() || undefined,
        mode,
        durationMin: Number(duration) as 15 | 30 | 60,
      },
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md">
        <form onSubmit={submit} noValidate>
          <DialogHeader icon={<ShieldAlert />}>
            <DialogTitle>Impersonate {workspaceName}</DialogTitle>
            <DialogDescription>
              You will see the merchant app as this tenant. The session is time-limited, every page view and action is audited, and the tenant
              sees it in their own audit log.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            <Field label="Reason" required error={reasonError} hint="Shown to the tenant in their audit log.">
              <Textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                onBlur={() => setTouched(true)}
                maxLength={500}
                showCount
                rows={3}
                placeholder="e.g. Merchant reports AI not replying on Messenger since 10am"
                autoFocus
              />
            </Field>
            <Field label="Ticket / reference" hint="Optional. Support ticket id or chat link.">
              <Input value={ticketRef} onChange={(e) => setTicketRef(e.target.value)} maxLength={120} placeholder="SUP-1042" />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Access">
                {() => (
                  <SegmentedControl<Mode>
                    label="Access mode"
                    value={mode}
                    onValueChange={setMode}
                    options={[
                      { value: "read_only", label: "Read-only", icon: <Eye /> },
                      ...(isSuper ? [{ value: "write" as const, label: "Write", icon: <PencilLine /> }] : []),
                    ]}
                  />
                )}
              </Field>
              <Field label="Duration">
                {() => (
                  <SegmentedControl<Duration>
                    label="Duration"
                    value={duration}
                    onValueChange={setDuration}
                    options={[
                      { value: "15", label: "15 min" },
                      { value: "30", label: "30 min" },
                      { value: "60", label: "60 min" },
                    ]}
                  />
                )}
              </Field>
            </div>
            {mode === "write" ? (
              <Alert tone="danger" title="Write access">
                You can change this tenant&apos;s data (orders, products, settings) and send messages to their customers. Use only when the merchant
                asked for it.
              </Alert>
            ) : null}
            {start.isError ? <Alert tone="danger">{errorMessage(start.error)}</Alert> : null}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant={mode === "write" ? "danger" : "primary"} loading={start.isPending || start.isSuccess} leftIcon={<Eye />}>
              Start session
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
