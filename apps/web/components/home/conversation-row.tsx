"use client";

import type { ConversationListItem } from "@ecom/contracts";
import { Hand, Sparkles, UserRound } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import type { Formatter } from "@/hooks/use-format";
import { cn } from "@/lib/utils";

/** Compact conversation row for dashboard cards (links into the inbox thread). */
export function ConversationRow({ c, fmt }: { c: ConversationListItem; fmt: Formatter }) {
  const t = useTranslations("home.recent");
  const waiting = c.aiMode === "human" && c.handoffReason !== null && c.status !== "closed";
  const unread = c.unreadCount > 0;
  return (
    <Link
      href={`/inbox?c=${c.id}`}
      className="group flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-hover focus-visible:bg-hover focus-visible:outline-none"
    >
      <Avatar name={c.contact.name} src={c.contact.avatarUrl} channel={c.channel} size="md" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex items-center gap-2">
          <span className={cn("truncate text-sm", unread ? "font-semibold text-fg" : "font-medium text-fg")}>{c.contact.name}</span>
          {waiting ? (
            <Badge tone="warning" size="sm" icon={<Hand />}>
              {t("waiting")}
            </Badge>
          ) : c.aiMode === "ai" ? (
            <Badge tone="ai" size="sm" icon={<Sparkles />}>
              {t("ai")}
            </Badge>
          ) : (
            <Badge tone="neutral" size="sm" icon={<UserRound />}>
              {t("human")}
            </Badge>
          )}
        </div>
        <p className={cn("truncate text-13", unread ? "text-fg-secondary" : "text-fg-tertiary")}>
          {c.lastMessageDirection === "outbound" ? <span className="text-fg-tertiary">{t("you")} </span> : null}
          {c.lastMessagePreview ?? t("noPreview")}
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1.5">
        <span className="text-xs text-fg-tertiary tabular">{c.lastMessageAt ? fmt.relativeShort(c.lastMessageAt) : ""}</span>
        {unread ? (
          <span className="min-w-5 rounded-full bg-brand px-1.5 text-center text-[11px] font-semibold leading-5 text-white tabular">
            {fmt.digits(c.unreadCount > 99 ? "99+" : c.unreadCount)}
          </span>
        ) : (
          <span className="h-5" />
        )}
      </div>
    </Link>
  );
}
