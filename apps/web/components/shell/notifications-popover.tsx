"use client";

import { AlertTriangle, Bell, BellOff, CheckCheck, Hand, ShoppingBag, UserCheck, UserPlus } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip } from "@/components/ui/tooltip";
import { useFormat } from "@/hooks/use-format";
import { cn } from "@/lib/utils";
import { type AppNotification, useNotifications } from "./realtime-bridge";

const KIND_ICON = {
  assigned: { Icon: UserCheck, cls: "bg-brand-subtle text-brand-text" },
  handoff: { Icon: Hand, cls: "bg-warning-subtle text-warning-text" },
  channel_broken: { Icon: AlertTriangle, cls: "bg-danger-subtle text-danger-text" },
  order_created: { Icon: ShoppingBag, cls: "bg-success-subtle text-success-text" },
  invite_accepted: { Icon: UserPlus, cls: "bg-info-subtle text-info-text" },
} as const;

const KIND_FALLBACK_KEY = {
  assigned: "notifications.assigned",
  handoff: "notifications.handoff",
  channel_broken: "notifications.channelIssue",
  order_created: "notifications.newOrder",
  invite_accepted: "notifications.inviteAccepted",
} as const;

export function NotificationsPopover() {
  const t = useTranslations("common");
  const fmt = useFormat();
  const { items, unread, markAllRead, markRead } = useNotifications();

  function title(n: AppNotification): string {
    // Producers pass `contactName` (handoff, assigned) or `name` (invite accepted); templates use either.
    const params = { name: n.params.contactName ?? "", contactName: "", channelName: "", number: "", customerName: "", ...n.params };
    if (t.has(n.titleKey as "notifications.generic")) return t(n.titleKey as "notifications.generic", params);
    return t(KIND_FALLBACK_KEY[n.kind], params);
  }

  return (
    <Popover>
      <span className="relative inline-flex">
        <Tooltip content={t("topbar.notifications")} side="bottom">
          <PopoverTrigger asChild>
            <IconButton label={t("topbar.notifications")} icon={<Bell />} tooltip={false} />
          </PopoverTrigger>
        </Tooltip>
        {unread > 0 ? (
          <span className="pointer-events-none absolute end-1 top-1 flex min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold leading-4 text-white ring-2 ring-surface tabular">
            {fmt.digits(unread > 9 ? "9+" : unread)}
          </span>
        ) : null}
      </span>
      <PopoverContent align="end" className="w-[380px] p-0">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold">{t("topbar.notifications")}</h2>
          {unread > 0 ? (
            <Button variant="ghost" size="xs" leftIcon={<CheckCheck />} onClick={markAllRead}>
              {t("topbar.markAllRead")}
            </Button>
          ) : null}
        </div>
        {items.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
            <div className="flex size-11 items-center justify-center rounded-full bg-muted text-fg-tertiary">
              <BellOff className="size-5" />
            </div>
            <p className="text-sm font-medium">{t("topbar.noNotifications")}</p>
            <p className="text-13 text-fg-tertiary">{t("topbar.noNotificationsHint")}</p>
          </div>
        ) : (
          <ul className="max-h-[420px] overflow-y-auto py-1">
            {items.map((n) => {
              const { Icon, cls } = KIND_ICON[n.kind];
              const body = (
                <>
                  <span className={cn("mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full", cls)}>
                    <Icon className="size-4" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className={cn("text-13", n.read ? "text-fg-secondary" : "font-medium text-fg")}>{title(n)}</span>
                    <span className="text-xs text-fg-tertiary">{fmt.relative(n.at)}</span>
                  </span>
                  {!n.read ? <span className="mt-2 size-2 shrink-0 rounded-full bg-brand" aria-hidden /> : null}
                </>
              );
              const cls2 = "flex w-full items-start gap-3 px-4 py-2.5 text-start transition-colors hover:bg-hover focus-visible:bg-hover focus-visible:outline-none";
              return (
                <li key={n.id}>
                  {n.href ? (
                    <Link href={n.href} onClick={() => markRead(n.id)} className={cls2}>
                      {body}
                    </Link>
                  ) : (
                    <button type="button" onClick={() => markRead(n.id)} className={cls2}>
                      {body}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
