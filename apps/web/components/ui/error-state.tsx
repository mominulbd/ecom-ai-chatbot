"use client";

import { AlertTriangle, RefreshCw, WifiOff } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { useErrorMessage } from "@/hooks/use-api-error";
import { ApiError } from "@/lib/api-error";
import { cn } from "@/lib/utils";
import { Button } from "./button";

export interface ErrorStateProps {
  title?: React.ReactNode;
  description?: React.ReactNode;
  /** The thrown error; used to pick a friendly message and show the request id. */
  error?: unknown;
  onRetry?: () => void;
  retrying?: boolean;
  size?: "sm" | "md";
  className?: string;
  actions?: React.ReactNode;
}

export function ErrorState({ title, description, error, onRetry, retrying, size = "md", className, actions }: ErrorStateProps) {
  const t = useTranslations("common");
  const errorMessage = useErrorMessage();
  const apiError = error instanceof ApiError ? error : null;
  const offline = apiError?.kind === "network";
  const message = description ?? (apiError ? errorMessage(apiError) : t("states.errorDescription"));

  return (
    <div
      role="alert"
      className={cn("flex flex-col items-center justify-center gap-4 text-center", size === "sm" ? "px-4 py-8" : "px-6 py-14", className)}
    >
      <div className="flex size-12 items-center justify-center rounded-full bg-danger-subtle text-danger-text">
        {offline ? <WifiOff className="size-5" /> : <AlertTriangle className="size-5" />}
      </div>
      <div className="flex max-w-md flex-col gap-1.5">
        <h3 className={cn("font-semibold text-fg", size === "sm" ? "text-sm" : "text-lg")}>{title ?? t("states.errorTitle")}</h3>
        <p className="text-sm text-fg-secondary">{message}</p>
        {apiError?.requestId ? (
          <p className="font-mono text-11 text-fg-tertiary">
            {t("states.requestId")}: {apiError.requestId}
          </p>
        ) : null}
      </div>
      {onRetry || actions ? (
        <div className="flex flex-wrap items-center justify-center gap-2">
          {onRetry ? (
            <Button variant="secondary" size="sm" onClick={onRetry} loading={retrying} leftIcon={<RefreshCw />}>
              {t("actions.retry")}
            </Button>
          ) : null}
          {actions}
        </div>
      ) : null}
    </div>
  );
}
