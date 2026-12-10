"use client";

import * as AvatarPrimitive from "@radix-ui/react-avatar";
import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { cn, hashHue, initials } from "@/lib/utils";
import { ChannelIcon, type ChannelKind } from "./channel-icon";

const avatarVariants = cva("relative inline-flex shrink-0 select-none", {
  variants: {
    size: {
      xs: "size-6 text-[10px]",
      sm: "size-8 text-xs",
      md: "size-10 text-sm",
      lg: "size-12 text-base",
      xl: "size-16 text-xl",
    },
  },
  defaultVariants: { size: "md" },
});

const channelBadgeSize = { xs: 12, sm: 14, md: 16, lg: 18, xl: 22 } as const;
const statusSize = { xs: "size-2", sm: "size-2.5", md: "size-3", lg: "size-3.5", xl: "size-4" } as const;

export interface AvatarProps extends VariantProps<typeof avatarVariants> {
  name?: string | null;
  src?: string | null;
  channel?: ChannelKind | (string & {}) | null;
  status?: "online" | "away" | "offline" | null;
  shape?: "circle" | "square";
  className?: string;
}

export function Avatar({ name, src, size = "md", channel, status, shape = "circle", className }: AvatarProps) {
  const s = size ?? "md";
  const hue = hashHue(name ?? "?");
  return (
    <span className={cn(avatarVariants({ size }), className)}>
      <AvatarPrimitive.Root
        className={cn("flex size-full items-center justify-center overflow-hidden", shape === "circle" ? "rounded-full" : "rounded-lg")}
      >
        {src ? <AvatarPrimitive.Image src={src} alt={name ?? ""} className="size-full object-cover" /> : null}
        <AvatarPrimitive.Fallback
          delayMs={src ? 400 : 0}
          className="flex size-full items-center justify-center font-semibold"
          style={{
            backgroundColor: `hsl(${hue} 70% 92%)`,
            color: `hsl(${hue} 55% 32%)`,
          }}
        >
          {initials(name)}
        </AvatarPrimitive.Fallback>
      </AvatarPrimitive.Root>
      {channel ? (
        <span className="absolute -end-0.5 -bottom-0.5 rounded-full ring-2 ring-surface">
          <ChannelIcon channel={channel} variant="badge" size={channelBadgeSize[s]} />
        </span>
      ) : null}
      {status && !channel ? (
        <span
          className={cn(
            "absolute end-0 bottom-0 rounded-full ring-2 ring-surface",
            statusSize[s],
            status === "online" && "bg-success",
            status === "away" && "bg-warning",
            status === "offline" && "bg-fg-disabled",
          )}
        />
      ) : null}
    </span>
  );
}

export function AvatarGroup({
  people,
  max = 4,
  size = "sm",
  className,
}: {
  people: { name: string; src?: string | null }[];
  max?: number;
  size?: "xs" | "sm" | "md";
  className?: string;
}) {
  const shown = people.slice(0, max);
  const rest = people.length - shown.length;
  return (
    <div className={cn("flex items-center -space-x-2", className)}>
      {shown.map((p, i) => (
        <Avatar key={`${p.name}-${i}`} name={p.name} src={p.src} size={size} className="rounded-full ring-2 ring-surface" />
      ))}
      {rest > 0 ? (
        <span
          className={cn(
            avatarVariants({ size }),
            "items-center justify-center rounded-full bg-muted font-semibold text-fg-secondary ring-2 ring-surface",
          )}
        >
          +{rest}
        </span>
      ) : null}
    </div>
  );
}

export type { ChannelKind };
