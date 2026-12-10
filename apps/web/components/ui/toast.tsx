"use client";

import { AlertCircle, AlertTriangle, CheckCircle2, Info, Loader2 } from "lucide-react";
import { Toaster as Sonner, toast as sonnerToast, type ExternalToast } from "sonner";

/** Mount once in the root providers. Theme follows the document `data-theme`. */
export function Toaster({ theme = "system" }: { theme?: "light" | "dark" | "system" }) {
  return (
    <Sonner
      theme={theme}
      position="bottom-right"
      closeButton
      gap={10}
      visibleToasts={4}
      icons={{
        success: <CheckCircle2 className="size-[18px] text-success" />,
        error: <AlertCircle className="size-[18px] text-danger" />,
        warning: <AlertTriangle className="size-[18px] text-warning" />,
        info: <Info className="size-[18px] text-info" />,
        loading: <Loader2 className="size-[18px] animate-spin text-fg-tertiary" />,
      }}
      toastOptions={{
        unstyled: false,
        classNames: {
          toast:
            "!rounded-xl !border !border-line !bg-surface-raised !text-fg !shadow-lg !font-sans !gap-3 !items-start !px-4 !py-3.5",
          title: "!text-sm !font-semibold",
          description: "!text-13 !text-fg-secondary",
          actionButton: "!rounded-md !bg-brand !text-white !text-xs !font-medium !h-7 !px-2.5",
          cancelButton: "!rounded-md !bg-muted !text-fg !text-xs !h-7",
          closeButton: "!bg-surface !border-line !text-fg-tertiary hover:!text-fg",
        },
      }}
    />
  );
}

type Opts = ExternalToast;

/** Typed toast helpers (Bangla/English strings are passed in already translated). */
export const toast = {
  success: (title: string, opts?: Opts) => sonnerToast.success(title, opts),
  error: (title: string, opts?: Opts) => sonnerToast.error(title, opts),
  warning: (title: string, opts?: Opts) => sonnerToast.warning(title, opts),
  info: (title: string, opts?: Opts) => sonnerToast.info(title, opts),
  message: (title: string, opts?: Opts) => sonnerToast(title, opts),
  loading: (title: string, opts?: Opts) => sonnerToast.loading(title, opts),
  dismiss: (id?: string | number) => sonnerToast.dismiss(id),
  promise: sonnerToast.promise,
};
