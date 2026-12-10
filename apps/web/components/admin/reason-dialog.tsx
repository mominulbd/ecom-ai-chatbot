"use client";

import * as React from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { useErrorMessage } from "@/hooks/use-api-error";

/** Confirmation that requires a written reason (suspend, reactivate ... every sensitive admin action). */
export function ReasonDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  tone = "primary",
  icon,
  pending,
  error,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  tone?: "primary" | "danger";
  icon?: React.ReactNode;
  pending?: boolean;
  error?: unknown;
  onConfirm: (reason: string) => void;
}) {
  const errorMessage = useErrorMessage();
  const [reason, setReason] = React.useState("");
  const [touched, setTouched] = React.useState(false);
  React.useEffect(() => {
    if (!open) {
      setReason("");
      setTouched(false);
    }
  }, [open]);
  const invalid = reason.trim().length < 5;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setTouched(true);
            if (!invalid) onConfirm(reason.trim());
          }}
          noValidate
        >
          <DialogHeader icon={icon}>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-3">
            <Field label="Reason" required error={touched && invalid ? "Reason is required (at least 5 characters)." : undefined}>
              <Textarea value={reason} onChange={(e) => setReason(e.target.value)} onBlur={() => setTouched(true)} maxLength={500} showCount rows={3} autoFocus />
            </Field>
            {error ? <Alert tone="danger">{errorMessage(error)}</Alert> : null}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant={tone === "danger" ? "danger" : "primary"} loading={pending}>
              {confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
