"use client";

import { useTranslations } from "next-intl";
import { useCallback } from "react";
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api-error";

/**
 * Localized message for any thrown error: contract error code → `common.errorCodes.<CODE>`,
 * otherwise the coarse kind → `common.errors.<kind>`.
 */
export function useErrorMessage() {
  const t = useTranslations("common");
  return useCallback(
    (error: unknown): string => {
      if (error instanceof ApiError) {
        if (error.code && t.has(`errorCodes.${error.code}`)) return t(`errorCodes.${error.code}`);
        return t(`errors.${error.kind}`);
      }
      return t("errors.unknown");
    },
    [t],
  );
}

/** `toastError(title, error)` — red toast with a localized description. */
export function useToastError() {
  const message = useErrorMessage();
  return useCallback((title: string, error: unknown) => toast.error(title, { description: message(error) }), [message]);
}
