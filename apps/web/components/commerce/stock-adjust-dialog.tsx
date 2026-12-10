"use client";

import type { ProductVariant } from "@ecom/contracts";
import { Minus, PackageCheck, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { toast } from "@/components/ui/toast";
import { useErrorMessage } from "@/hooks/use-api-error";
import { useFormat } from "@/hooks/use-format";
import { toLatinDigits } from "@/lib/format";
import { useApiMutation, useInvalidate } from "@/lib/query";

type Mode = "add" | "remove" | "set";

export interface StockAdjustDialogProps {
  productId: string;
  variant: Pick<ProductVariant, "id" | "title" | "stockQty" | "sku"> | null;
  onOpenChange: (open: boolean) => void;
  onAdjusted: (variant: ProductVariant) => void;
}

/** Atomic stock change for one variant (receive stock, write off, or set the counted quantity). */
export function StockAdjustDialog({ productId, variant, onOpenChange, onAdjusted }: StockAdjustDialogProps) {
  const t = useTranslations("catalog.stockDialog");
  const fmt = useFormat();
  const errorMessage = useErrorMessage();
  const invalidate = useInvalidate();
  const [mode, setMode] = React.useState<Mode>("add");
  const [text, setText] = React.useState("");
  const adjust = useApiMutation("adjustStock");

  React.useEffect(() => {
    if (variant) {
      setMode("add");
      setText("");
      adjust.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset only when a new variant opens
  }, [variant?.id]);

  const qty = /^\d+$/.test(toLatinDigits(text.trim())) ? Number(toLatinDigits(text.trim())) : null;
  const current = variant?.stockQty ?? 0;
  const next = qty === null ? null : mode === "add" ? current + qty : mode === "remove" ? current - qty : qty;
  const invalid = text.trim() !== "" && (qty === null || (next !== null && next < 0));

  const submit = async () => {
    if (!variant || qty === null || next === null || next < 0) return;
    const body = mode === "set" ? ({ mode: "set", quantity: qty } as const) : ({ mode: "adjust", delta: mode === "add" ? qty : -qty } as const);
    try {
      const updated = await adjust.mutateAsync({ params: { productId, variantId: variant.id }, body });
      onAdjusted(updated);
      await invalidate("listProducts");
      toast.success(t("saved", { count: fmt.number(updated.stockQty) }));
      onOpenChange(false);
    } catch {
      /* shown inline */
    }
  };

  return (
    <Dialog open={Boolean(variant)} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader icon={<PackageCheck />}>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>
            {variant?.title}
            {variant?.sku ? <span className="ms-2 font-mono text-xs text-fg-tertiary">{variant.sku}</span> : null}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          <SegmentedControl
            label={t("mode")}
            value={mode}
            onValueChange={setMode}
            className="w-full"
            options={[
              { value: "add", label: t("add"), icon: <Plus /> },
              { value: "remove", label: t("remove"), icon: <Minus /> },
              { value: "set", label: t("set") },
            ]}
          />
          <Field label={mode === "set" ? t("countedLabel") : t("quantityLabel")} error={invalid ? t("invalid") : undefined}>
            <Input
              inputMode="numeric"
              autoFocus
              value={text}
              className="tabular"
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && void submit()}
            />
          </Field>
          <div className="flex items-center justify-between rounded-lg border border-line bg-subtle px-3 py-2.5 text-13">
            <span className="text-fg-secondary">{t("current", { count: fmt.number(current) })}</span>
            <span className="font-semibold text-fg tabular">{next !== null && next >= 0 ? t("after", { count: fmt.number(next) }) : "—"}</span>
          </div>
          {adjust.isError ? <Alert tone="danger">{errorMessage(adjust.error)}</Alert> : null}
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t("cancel")}
          </Button>
          <Button disabled={qty === null || invalid} loading={adjust.isPending} onClick={() => void submit()}>
            {t("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
