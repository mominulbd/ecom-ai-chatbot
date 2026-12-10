"use client";

import type { ChannelConnection } from "@ecom/contracts";
import { Activity, Copy, MessageSquareText, MoreHorizontal, PencilLine, Plug, RefreshCw, Sparkles, Unplug, Webhook } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { IconButton } from "@/components/ui/icon-button";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import { Tooltip } from "@/components/ui/tooltip";
import { useFormat } from "@/hooks/use-format";
import { cn } from "@/lib/utils";
import { CHANNEL_KIND, LEVEL_TONE } from "../_lib/channel-meta";

export interface ConnectionRowProps {
  channel: ChannelConnection;
  canManage: boolean;
  aiPending: boolean;
  reconnecting: boolean;
  onToggleAi: (on: boolean) => void;
  onOpenHealth: () => void;
  onCheck: () => void;
  onResubscribe: () => void;
  onReconnect: () => void;
  onRename: () => void;
  onDisconnect: () => void;
}

export function ConnectionRow({
  channel,
  canManage,
  aiPending,
  reconnecting,
  onToggleAi,
  onOpenHealth,
  onCheck,
  onResubscribe,
  onReconnect,
  onRename,
  onDisconnect,
}: ConnectionRowProps) {
  const t = useTranslations("channels");
  const fmt = useFormat();
  const level = channel.health.level;
  const needsReauth = channel.status === "needs_reauth";
  const issues = channel.health.checks.filter((c) => c.status === "fail" || c.status === "warn").length;
  const lastEventAt = channel.health.lastEventAt;
  const router = useRouter();
  const templatesHref = `/channels/whatsapp/templates?channel=${channel.id}`;

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(channel.externalId);
      toast.success(t("list.idCopied"));
    } catch {
      /* clipboard unavailable */
    }
  };

  return (
    <li
      className={cn(
        "group relative flex flex-col gap-4 px-5 py-4 transition-colors hover:bg-hover/50 md:flex-row md:items-center",
        level === "broken" && "bg-danger-subtle/25",
      )}
    >
      {level !== "healthy" ? <span aria-hidden className={cn("absolute inset-y-3 start-0 w-0.5 rounded-full", level === "broken" ? "bg-danger" : "bg-warning")} /> : null}

      <div className="flex min-w-0 flex-1 items-center gap-3.5">
        <Avatar name={channel.name} src={channel.pictureUrl} channel={CHANNEL_KIND[channel.type]} size="lg" />
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="truncate text-sm font-semibold text-fg">{channel.name}</span>
            <Badge size="sm" tone="outline">
              {t(`types.${channel.type}`)}
            </Badge>
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-tertiary">
            {channel.username ? <span className="truncate">{channel.type === "whatsapp" ? channel.username : `@${channel.username}`}</span> : null}
            <button type="button" onClick={copyId} className="inline-flex items-center gap-1 font-mono hover:text-fg-secondary" title={t("list.copyId")}>
              {channel.externalId}
              <Copy className="size-3 opacity-0 transition-opacity group-hover:opacity-100" />
            </button>
            <span className="inline-flex items-center gap-1">
              <Activity className="size-3" />
              {lastEventAt ? t("list.lastEvent", { time: fmt.relativeShort(lastEventAt) }) : t("list.noEvents")}
            </span>
            {channel.connectedBy ? <span className="hidden lg:inline">{t("list.connectedBy", { name: channel.connectedBy.name })}</span> : null}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2.5 md:gap-4">
        <button
          type="button"
          onClick={onOpenHealth}
          className="rounded-full focus-visible:shadow-focus focus-visible:outline-none"
          aria-label={t("actions.viewHealth")}
        >
          <Badge tone={needsReauth ? "danger" : LEVEL_TONE[level]} dot pulse={level === "broken"} className="cursor-pointer">
            {needsReauth ? t("status.needs_reauth") : t(`level.${level}`)}
            {issues > 0 && !needsReauth ? <span className="tabular opacity-70">· {fmt.number(issues)}</span> : null}
          </Badge>
        </button>

        {needsReauth && canManage ? (
          <Button size="sm" variant="primary" leftIcon={<Plug />} loading={reconnecting} onClick={onReconnect}>
            {t("actions.reconnect")}
          </Button>
        ) : null}

        {channel.type === "whatsapp" ? (
          <Link href={templatesHref} className={buttonVariants({ variant: "secondary", size: "sm" })}>
            <MessageSquareText className="text-ch-whatsapp" />
            <span className="hidden sm:inline">{t("actions.templates")}</span>
          </Link>
        ) : null}

        <div className="flex items-center gap-2 rounded-lg border border-line bg-surface px-2.5 py-1.5">
          <Sparkles className={cn("size-3.5", channel.aiEnabled ? "text-ai" : "text-fg-tertiary")} />
          <span className="hidden text-xs font-medium text-fg-secondary sm:inline">{t("list.ai")}</span>
          <Tooltip content={channel.aiEnabled ? t("toasts.aiOn") : t("toasts.aiOff")}>
            <span>
              <Switch
                size="sm"
                tone="ai"
                checked={channel.aiEnabled}
                disabled={!canManage || aiPending}
                onCheckedChange={onToggleAi}
                aria-label={t("list.ai")}
              />
            </span>
          </Tooltip>
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <IconButton variant="ghost" size="sm" label={t("actions.menu")} icon={<MoreHorizontal />} tooltip={false} />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-52">
            <DropdownMenuItem onSelect={onOpenHealth} icon={<Activity />}>
              {t("actions.viewHealth")}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onCheck} icon={<RefreshCw />}>
              {t("actions.checkNow")}
            </DropdownMenuItem>
            {channel.type === "whatsapp" ? (
              <DropdownMenuItem onSelect={() => router.push(templatesHref)} icon={<MessageSquareText />}>
                {t("actions.templates")}
              </DropdownMenuItem>
            ) : null}
            {canManage ? (
              <>
                <DropdownMenuItem onSelect={onResubscribe} icon={<Webhook />}>
                  {t("actions.resubscribe")}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={onReconnect} icon={<Plug />}>
                  {t("actions.reconnect")}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={onRename} icon={<PencilLine />}>
                  {t("actions.rename")}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={onDisconnect} destructive icon={<Unplug />}>
                  {t("actions.disconnect")}
                </DropdownMenuItem>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </li>
  );
}
