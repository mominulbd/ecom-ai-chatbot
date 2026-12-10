"use client";

import type { ChannelConnection } from "@ecom/contracts";
import { ArrowRight, Check, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChannelIcon, type ChannelKind } from "@/components/ui/channel-icon";
import { cn } from "@/lib/utils";
import type { ConnectFlow } from "../_lib/channel-meta";
import { useConnectFlows } from "./connect-flows";

interface CardDef {
  flow: ConnectFlow;
  key: "facebook" | "instagram" | "whatsapp";
  marks: ChannelKind[];
  /** Background wash using the channel colour (decorative; never behind text). */
  glow: string;
  configured: boolean;
}

export function ConnectCards({ channels, canManage }: { channels: ChannelConnection[]; canManage: boolean }) {
  const t = useTranslations("channels.cards");
  const { start, pending, meta } = useConnectFlows();

  const cards: CardDef[] = [
    { flow: "facebook", key: "facebook", marks: ["facebook", "messenger"], glow: "from-ch-facebook/15", configured: true },
    { flow: "instagram", key: "instagram", marks: ["instagram"], glow: "from-ch-instagram/15", configured: true },
    { flow: "whatsapp", key: "whatsapp", marks: ["whatsapp"], glow: "from-ch-whatsapp/15", configured: Boolean(meta.appId && meta.waConfigId) },
  ];

  const countFor = (flow: ConnectFlow) => {
    if (flow === "facebook") return new Set(channels.filter((c) => c.type === "messenger" || c.type === "fb_comments").map((c) => c.externalId)).size;
    return channels.filter((c) => c.type === flow).length;
  };
  const noneConnected = channels.length === 0;

  return (
    <div className="grid gap-4 md:grid-cols-3">
      {cards.map((card) => {
        const count = countFor(card.flow);
        const connected = count > 0;
        const highlight = noneConnected && card.flow === "facebook";
        return (
          <div
            key={card.key}
            className={cn(
              "group relative flex flex-col overflow-hidden rounded-2xl border bg-surface shadow-xs transition-[box-shadow,border-color,transform] duration-200 hover:-translate-y-0.5 hover:shadow-md",
              highlight ? "border-brand/40 ring-4 ring-brand-subtle" : "border-line hover:border-line-hover",
            )}
          >
            <div aria-hidden className={cn("pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b to-transparent", card.glow)} />
            <div className="relative flex flex-1 flex-col gap-4 p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex -space-x-2 rtl:space-x-reverse">
                  {card.marks.map((m) => (
                    <span key={m} className="flex size-11 items-center justify-center rounded-xl border border-line bg-surface shadow-xs">
                      <ChannelIcon channel={m} size={22} />
                    </span>
                  ))}
                </div>
                {connected ? (
                  <Badge tone="success" dot>
                    {t("connectedCount", { count })}
                  </Badge>
                ) : highlight ? (
                  <Badge tone="brand">{t("recommended")}</Badge>
                ) : (
                  <Badge tone="outline">{t("notConnected")}</Badge>
                )}
              </div>
              <div className="flex flex-col gap-1">
                <h3 className="text-base font-semibold text-fg">{t(`${card.key}.title`)}</h3>
                <p className="text-13 text-fg-secondary">{t(`${card.key}.description`)}</p>
              </div>
              <ul className="flex flex-col gap-2">
                {(["f1", "f2", "f3"] as const).map((f) => (
                  <li key={f} className="flex items-start gap-2 text-13 text-fg-secondary">
                    <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-brand-subtle text-brand-text">
                      <Check className="size-3" strokeWidth={3} />
                    </span>
                    {t(`${card.key}.${f}`)}
                  </li>
                ))}
              </ul>
            </div>
            <div className="relative border-t border-line bg-subtle/60 px-5 py-3.5">
              {card.configured ? (
                <Button
                  block
                  variant={connected ? "secondary" : "primary"}
                  disabled={!canManage || (pending !== null && pending !== card.flow)}
                  loading={pending === card.flow}
                  leftIcon={connected ? <Plus /> : undefined}
                  rightIcon={connected ? undefined : <ArrowRight className="rtl:rotate-180" />}
                  onClick={() => start(card.flow)}
                >
                  {connected ? t(`${card.key}.addMore`) : t(`${card.key}.connect`)}
                </Button>
              ) : (
                <p className="text-center text-13 text-fg-tertiary">{t("notConfigured")}</p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
