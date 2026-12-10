"use client";

import type { WaTemplateQuality, WaTemplateStatus } from "@ecom/contracts";
import { useTranslations } from "next-intl";
import type { z } from "zod";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export const STATUS_TONE: Record<WaTemplateStatus, BadgeTone> = {
  APPROVED: "success",
  PENDING: "warning",
  IN_APPEAL: "warning",
  REJECTED: "danger",
  PAUSED: "danger",
  DISABLED: "danger",
  FLAGGED: "warning",
  LIMIT_EXCEEDED: "danger",
  PENDING_DELETION: "neutral",
  DELETED: "neutral",
  ARCHIVED: "neutral",
};

export function TemplateStatusBadge({ status, size = "md" }: { status: WaTemplateStatus; size?: "sm" | "md" }) {
  const t = useTranslations("channels.templates.status");
  return (
    <Badge tone={STATUS_TONE[status]} size={size} dot pulse={status === "PENDING"}>
      {t(status)}
    </Badge>
  );
}

const QUALITY_DOT: Record<WaTemplateQuality, string> = {
  GREEN: "bg-success",
  YELLOW: "bg-warning",
  RED: "bg-danger",
  UNKNOWN: "bg-fg-tertiary/50",
};

export function QualityIndicator({ quality, withLabel }: { quality: WaTemplateQuality; withLabel?: boolean }) {
  const t = useTranslations("channels.templates.quality");
  return (
    <Tooltip content={t(`hint.${quality}`)}>
      <span className="inline-flex items-center gap-1.5 text-xs text-fg-secondary">
        <span className={cn("size-2 rounded-full", QUALITY_DOT[quality])} />
        {withLabel ? t(quality) : <span className="sr-only">{t(quality)}</span>}
      </span>
    </Tooltip>
  );
}

/** Validation codes produced by @ecom/contracts template rules (have a translation under channels.templates.validation). */
export const KNOWN_VALIDATION_CODES = new Set([
  "variables_must_be_numbers",
  "variables_not_sequential",
  "variables_malformed",
  "header_one_variable",
  "example_required",
  "examples_count_mismatch",
  "variable_at_edge",
  "adjacent_variables",
  "too_many_variables",
  "footer_no_variables",
  "too_many_quick_replies",
  "too_many_url_buttons",
  "too_many_phone_buttons",
  "quick_replies_not_grouped",
  "duplicate_button_text",
  "invalid_url",
  "url_variable_at_end",
  "authentication_not_supported",
  "otp_only_authentication",
  "unsupported_components",
  "name_format",
  "invalid_phone",
  "invalid_language",
  "media_not_ready",
  "media_format_mismatch",
  "media_too_large",
  "required",
  "count_mismatch",
  "too_long",
  "param_whitespace",
]);

/** zod issues -> { "components.body.text": "variables_not_sequential" } (first code per path). */
export function issuesToCodes(issues: z.core.$ZodIssue[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of issues) {
    const key = issue.path.join(".");
    if (out[key]) continue;
    out[key] = KNOWN_VALIDATION_CODES.has(issue.message)
      ? issue.message
      : issue.code === "too_small"
        ? "required"
        : issue.code === "too_big"
          ? "too_long"
          : "invalid";
  }
  return out;
}

/** API VALIDATION_FAILED fields -> codes. */
export function apiFieldsToCodes(fields: Record<string, string[]> | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(fields ?? {})) {
    const first = v[0] ?? "invalid";
    out[k] = KNOWN_VALIDATION_CODES.has(first) ? first : "invalid";
  }
  return out;
}
