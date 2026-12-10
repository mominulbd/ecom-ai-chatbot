"use client";

import type { ChannelConnection, ChannelHealth, HealthCheck } from "@ecom/contracts";
import { AlertCircle, AlertTriangle, CheckCircle2, CircleHelp, RefreshCw, Webhook } from "lucide-react";
import { useTranslations } from "next-intl";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useFormat } from "@/hooks/use-format";
import { cn } from "@/lib/utils";
import { CHANNEL_KIND, LEVEL_TONE, healthMessageKey } from "../_lib/channel-meta";

const STATE_ICON = {
  ok: { Icon: CheckCircle2, cls: "bg-success-subtle text-success-text" },
  warn: { Icon: AlertTriangle, cls: "bg-warning-subtle text-warning-text" },
  fail: { Icon: AlertCircle, cls: "bg-danger-subtle text-danger-text" },
  unknown: { Icon: CircleHelp, cls: "bg-muted text-fg-tertiary" },
} as const;

const ORDER: Record<HealthCheck["status"], number> = { fail: 0, warn: 1, unknown: 2, ok: 3 };

export interface HealthSheetProps {
  channel: ChannelConnection | null;
  onOpenChange: (open: boolean) => void;
  canManage: boolean;
  checking: boolean;
  resubscribing: boolean;
  onCheck: () => void;
  onResubscribe: () => void;
  onReconnect: () => void;
}

function CheckRow({ check }: { check: HealthCheck }) {
  const t = useTranslations("channels.health");
  const tn = useTranslations("channels");
  const { Icon, cls } = STATE_ICON[check.status];
  const msgKey = healthMessageKey(check.messageKey);
  const message = msgKey && tn.has(msgKey) ? tn(msgKey) : null;
  return (
    <li className="flex gap-3 rounded-xl border border-line bg-surface px-4 py-3">
      <span className={cn("mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full", cls)}>
        <Icon className="size-4" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-medium text-fg">{t.has(`checks.${check.key}`) ? t(`checks.${check.key}`) : check.key}</span>
          <span className={cn("text-xs font-medium", check.status === "ok" ? "text-success-text" : check.status === "warn" ? "text-warning-text" : check.status === "fail" ? "text-danger-text" : "text-fg-tertiary")}>
            {t(`state.${check.status}`)}
          </span>
        </div>
        {message ? <p className="text-13 text-fg-secondary">{message}</p> : null}
        {check.detail && check.status !== "ok" ? <p className="truncate font-mono text-11 text-fg-tertiary" title={check.detail}>{check.detail}</p> : null}
      </div>
    </li>
  );
}

function WhatsAppPanel({ health }: { health: ChannelHealth }) {
  const t = useTranslations("channels.health");
  const wa = health.whatsapp;
  if (!wa) return null;
  const qualityTone = wa.qualityRating === "GREEN" ? "success" : wa.qualityRating === "YELLOW" ? "warning" : wa.qualityRating === "RED" ? "danger" : "neutral";
  return (
    <dl className="grid grid-cols-2 gap-3 rounded-xl border border-line bg-subtle p-4 text-13">
      <div className="flex flex-col gap-1">
        <dt className="text-fg-tertiary">{t("whatsappNumber")}</dt>
        <dd className="font-mono text-fg">{wa.displayPhoneNumber ?? "—"}</dd>
      </div>
      <div className="flex flex-col gap-1">
        <dt className="text-fg-tertiary">{t("whatsappQuality")}</dt>
        <dd>
          <Badge size="sm" tone={qualityTone} dot>
            {wa.qualityRating}
          </Badge>
        </dd>
      </div>
      <div className="flex flex-col gap-1">
        <dt className="text-fg-tertiary">{t("whatsappTier")}</dt>
        <dd className="font-mono text-fg">{wa.messagingTier ?? "—"}</dd>
      </div>
      {wa.coexistence ? (
        <div className="flex flex-col gap-1">
          <dt className="text-fg-tertiary">{t("coexistence")}</dt>
          <dd>
            <Badge size="sm" tone="brand">
              <CheckCircle2 />
              WhatsApp Business app
            </Badge>
          </dd>
        </div>
      ) : null}
    </dl>
  );
}

export function HealthSheet({ channel, onOpenChange, canManage, checking, resubscribing, onCheck, onResubscribe, onReconnect }: HealthSheetProps) {
  const t = useTranslations("channels");
  const tc = useTranslations("common.actions");
  const fmt = useFormat();
  const health = channel?.health;
  const checks = health ? [...health.checks].sort((a, b) => ORDER[a.status] - ORDER[b.status]) : [];
  const tokenBroken = checks.some((c) => c.key === "token_valid" && c.status === "fail") || channel?.status === "needs_reauth";
  const webhookBroken = checks.some((c) => c.key === "webhook_subscribed" && c.status !== "ok");

  return (
    <Sheet open={channel !== null} onOpenChange={onOpenChange}>
      <SheetContent side="right" width="md" closeLabel={tc("close")}>
        {channel && health ? (
          <>
            <SheetHeader>
              <div className="flex items-center gap-3">
                <Avatar name={channel.name} src={channel.pictureUrl} channel={CHANNEL_KIND[channel.type]} size="lg" />
                <div className="flex min-w-0 flex-col gap-1">
                  <SheetTitle className="truncate">{channel.name}</SheetTitle>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge size="sm" tone={LEVEL_TONE[health.level]} dot pulse={health.level === "broken"}>
                      {t(`level.${health.level}`)}
                    </Badge>
                    <span className="text-xs text-fg-tertiary">{t(`types.${channel.type}`)}</span>
                  </div>
                </div>
              </div>
              <SheetDescription>{t("health.description")}</SheetDescription>
            </SheetHeader>
            <SheetBody className="flex flex-col gap-4">
              {health.level === "healthy" && checks.length > 0 ? <Alert tone="success">{t("health.allGood")}</Alert> : null}
              {tokenBroken && canManage ? (
                <Alert
                  tone="danger"
                  action={
                    <Button size="sm" variant="danger" onClick={onReconnect}>
                      {t("actions.reconnect")}
                    </Button>
                  }
                >
                  {t("health.token_invalid")}
                </Alert>
              ) : null}
              <WhatsAppPanel health={health} />
              {checks.length > 0 ? (
                <ul className="flex flex-col gap-2">
                  {checks.map((c) => (
                    <CheckRow key={c.key} check={c} />
                  ))}
                </ul>
              ) : (
                <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-13 text-fg-tertiary">{t("health.notChecked")}</p>
              )}
              {health.lastError ? (
                <div className="rounded-xl border border-line bg-subtle px-4 py-3">
                  <p className="text-xs font-medium text-fg-tertiary">{t("health.lastError")}</p>
                  <p className="mt-1 break-words font-mono text-11 text-fg-secondary">{health.lastError}</p>
                </div>
              ) : null}
              <p className="text-xs text-fg-tertiary">
                {health.checkedAt ? t("health.checkedAt", { time: fmt.relative(health.checkedAt) }) : t("health.notChecked")}
              </p>
            </SheetBody>
            <SheetFooter>
              {canManage && webhookBroken ? (
                <Button variant="secondary" leftIcon={<Webhook />} loading={resubscribing} onClick={onResubscribe}>
                  {t("actions.resubscribe")}
                </Button>
              ) : null}
              <Button variant={webhookBroken && canManage ? "ghost" : "secondary"} leftIcon={<RefreshCw />} loading={checking} onClick={onCheck}>
                {t("health.recheck")}
              </Button>
            </SheetFooter>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
