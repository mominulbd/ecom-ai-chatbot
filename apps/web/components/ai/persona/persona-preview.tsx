"use client";

import type { Honorific, MessagingChannel, ReplyLanguage, Tone } from "@ecom/contracts";
import { Eye, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { ChannelIcon } from "@/components/ui/channel-icon";
import { cn } from "@/lib/utils";
import { CHANNEL_BUBBLE } from "../shared/phone-frame";
import { SAMPLE_CUSTOMER, sampleReply, type SampleLanguage } from "./persona-samples";

export interface PersonaPreviewProps {
  businessName: string;
  tone: Tone;
  honorific: Honorific;
  replyLanguage: ReplyLanguage;
  disclosure: string;
  enabled: boolean;
}

/** Live preview of how the persona sounds. "auto" mirrors the customer, so it lets you switch the sample customer. */
export function PersonaPreview({ businessName, tone, honorific, replyLanguage, disclosure, enabled }: PersonaPreviewProps) {
  const t = useTranslations("ai.persona.preview");
  const tc = useTranslations("ai.common");
  const [autoLang, setAutoLang] = React.useState<SampleLanguage>("bn");
  const [channel, setChannel] = React.useState<MessagingChannel>("messenger");
  const customerLang: SampleLanguage = replyLanguage === "auto" ? autoLang : replyLanguage;
  const replyLang: SampleLanguage = replyLanguage === "auto" ? autoLang : replyLanguage;
  const palette = CHANNEL_BUBBLE[channel];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <Eye className="size-4 text-fg-tertiary" />
          {t("title")}
        </h3>
        <div className="flex items-center gap-1 rounded-lg border border-line bg-surface p-0.5">
          {(["messenger", "instagram", "whatsapp"] as const).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setChannel(c)}
              aria-pressed={channel === c}
              aria-label={tc(`channels.${c}`)}
              className={cn(
                "flex size-7 items-center justify-center rounded-md transition-colors focus-visible:shadow-focus focus-visible:outline-none",
                channel === c ? "bg-muted" : "opacity-60 hover:opacity-100",
              )}
            >
              <ChannelIcon channel={c} size={15} />
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-line shadow-sm">
        <div className="flex items-center gap-2.5 border-b border-line bg-surface px-4 py-3">
          <span className="flex size-8 items-center justify-center rounded-full bg-brand-subtle text-xs font-semibold text-brand-text">
            {businessName.slice(0, 1).toUpperCase()}
          </span>
          <div className="flex min-w-0 flex-col leading-tight">
            <span className="truncate text-sm font-semibold">{businessName}</span>
            <span className="text-11 text-fg-tertiary">{t("activeNow")}</span>
          </div>
          {!enabled ? (
            <Badge size="sm" tone="warning" className="ms-auto">
              {t("aiOff")}
            </Badge>
          ) : null}
        </div>
        <div className={cn("flex min-h-[340px] flex-col gap-3 px-3 py-4", palette.canvas)}>
          <div className="mx-auto max-w-[90%] rounded-lg bg-surface/80 px-3 py-1.5 text-center text-11 leading-relaxed text-fg-tertiary shadow-xs">
            {disclosure.trim() || t("disclosureEmpty")}
          </div>
          <div className="flex justify-start">
            <div className={cn("max-w-[82%] rounded-2xl rounded-es-md px-3.5 py-2 text-sm leading-relaxed", palette.incoming)}>{SAMPLE_CUSTOMER[customerLang]}</div>
          </div>
          <div className="flex flex-col items-end gap-1">
            <div className={cn("max-w-[86%] rounded-2xl rounded-ee-md px-3.5 py-2 text-sm leading-relaxed", palette.outgoing)}>{sampleReply(tone, honorific, replyLang)}</div>
            <span className="flex items-center gap-1 text-11 text-ai-text">
              <Sparkles className="size-3" />
              {t("aiReplied")}
            </span>
          </div>
        </div>
      </div>

      {replyLanguage === "auto" ? (
        <div className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-3">
          <span className="text-xs font-medium text-fg-secondary">{t("customerWrites")}</span>
          <div className="flex flex-wrap gap-1.5">
            {(["bn", "banglish", "en"] as const).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setAutoLang(l)}
                aria-pressed={autoLang === l}
                className={cn(
                  "h-7 rounded-full border px-3 text-xs font-medium transition-colors focus-visible:shadow-focus focus-visible:outline-none",
                  autoLang === l ? "border-ai bg-ai-subtle text-ai-text" : "border-line text-fg-secondary hover:bg-hover",
                )}
              >
                {t(`sampleLang.${l}`)}
              </button>
            ))}
          </div>
          <p className="text-xs text-fg-tertiary">{t("autoHint")}</p>
        </div>
      ) : null}
      <p className="text-xs text-fg-tertiary">{t("note")}</p>
    </div>
  );
}
