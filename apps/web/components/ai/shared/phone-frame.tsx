"use client";

import type { MessagingChannel } from "@ecom/contracts";
import { ChevronLeft, Info, Phone, Video } from "lucide-react";
import * as React from "react";
import { Avatar } from "@/components/ui/avatar";
import { ChannelIcon } from "@/components/ui/channel-icon";
import { cn } from "@/lib/utils";

/** Bubble colours per channel so previews feel like the real app (channel identity, not decoration). */
export const CHANNEL_BUBBLE: Record<MessagingChannel, { outgoing: string; incoming: string; canvas: string }> = {
  messenger: { outgoing: "bg-ch-messenger text-white", incoming: "bg-muted text-fg", canvas: "bg-surface" },
  instagram: {
    outgoing: "bg-[linear-gradient(135deg,#6228d7,#a33fd0_60%,#ee2a7b)] text-white",
    incoming: "bg-muted text-fg",
    canvas: "bg-surface",
  },
  whatsapp: {
    outgoing: "bg-[#d9fdd3] text-[#111b21] dark:bg-[#005c4b] dark:text-[#e9edef]",
    incoming: "bg-surface text-fg shadow-xs",
    canvas: "bg-[#efeae2] dark:bg-[#0b141a]",
  },
};

export interface PhoneFrameProps {
  channel: MessagingChannel;
  /** Name shown in the chat header (the business). */
  title: string;
  subtitle?: React.ReactNode;
  avatarUrl?: string | null;
  children: React.ReactNode;
  /** Composer / footer rendered inside the device. */
  footer?: React.ReactNode;
  className?: string;
  /** Fixed device height (CSS length). */
  height?: string;
}

/** Phone-shaped chat frame used by Test Lab and playbook previews. */
export function PhoneFrame({ channel, title, subtitle, avatarUrl, children, footer, className, height = "640px" }: PhoneFrameProps) {
  const palette = CHANNEL_BUBBLE[channel];
  return (
    <div
      className={cn(
        "relative mx-auto flex w-full max-w-[380px] flex-col overflow-hidden rounded-[2.25rem] border-[10px] border-[#0f172a] bg-[#0f172a] shadow-[0_30px_60px_-20px_rgb(15_23_42/0.45)] dark:border-[#1e293b] dark:bg-[#1e293b]",
        className,
      )}
      style={{ height }}
    >
      {/* notch */}
      <div aria-hidden className="absolute left-1/2 top-1.5 z-10 h-5 w-24 -translate-x-1/2 rounded-full bg-[#0f172a] dark:bg-[#1e293b]" />
      <div className={cn("flex min-h-0 flex-1 flex-col overflow-hidden rounded-[1.6rem]", palette.canvas)}>
        <div
          className={cn(
            "flex shrink-0 items-center gap-2.5 border-b px-3 pb-2.5 pt-8",
            channel === "whatsapp" ? "border-transparent bg-[#008069] text-white dark:bg-[#202c33]" : "border-line bg-surface text-fg",
          )}
        >
          <ChevronLeft className="size-5 shrink-0 opacity-80 rtl:rotate-180" aria-hidden />
          <div className="relative">
            <Avatar name={title} src={avatarUrl ?? undefined} size="sm" />
            <span className="absolute -bottom-0.5 -end-0.5">
              <ChannelIcon channel={channel} variant="badge" size={14} />
            </span>
          </div>
          <div className="flex min-w-0 flex-1 flex-col leading-tight">
            <span className="truncate text-sm font-semibold">{title}</span>
            {subtitle ? <span className={cn("truncate text-11", channel === "whatsapp" ? "text-white/80" : "text-fg-tertiary")}>{subtitle}</span> : null}
          </div>
          <div className={cn("flex items-center gap-3", channel === "messenger" ? "text-ch-messenger" : "opacity-80")} aria-hidden>
            <Phone className="size-4" />
            <Video className="size-4" />
            {channel === "whatsapp" ? null : <Info className="size-4" />}
          </div>
        </div>
        <div className="flex min-h-0 flex-1 flex-col">{children}</div>
        {footer ? <div className="shrink-0">{footer}</div> : null}
      </div>
    </div>
  );
}
