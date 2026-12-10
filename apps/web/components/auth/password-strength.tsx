"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

/** 0–4 heuristic score (length, classes, common patterns). Server enforces the real policy. */
export function passwordScore(pw: string): number {
  if (!pw) return 0;
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  if (/^(.)\1+$/.test(pw) || /^(1234|password|qwerty|abc)/i.test(pw)) score = Math.min(score, 1);
  return Math.min(4, Math.max(1, score - (pw.length < 8 ? 1 : 0)));
}

export function PasswordStrength({ password }: { password: string }) {
  const t = useTranslations("auth.strength");
  if (!password) return null;
  const score = passwordScore(password);
  const labels = ["weak", "weak", "fair", "good", "strong"] as const;
  const colors = ["bg-danger", "bg-danger", "bg-warning", "bg-success", "bg-success"];
  return (
    <div className="flex items-center gap-3" aria-live="polite">
      <div className="flex flex-1 gap-1" aria-hidden>
        {[1, 2, 3, 4].map((i) => (
          <span key={i} className={cn("h-1 flex-1 rounded-full transition-colors", i <= score ? colors[score] : "bg-muted")} />
        ))}
      </div>
      <span className="text-xs text-fg-tertiary">
        {t("label")}: <span className="font-medium text-fg-secondary">{t(labels[score] ?? "weak")}</span>
      </span>
    </div>
  );
}
