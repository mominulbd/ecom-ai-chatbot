"use client";

import type { Attachment, Message, MessageContent } from "@ecom/contracts";
import {
  AlertTriangle,
  Bot,
  Check,
  CheckCheck,
  Clock,
  ExternalLink,
  FileText,
  HelpCircle,
  ImageOff,
  MapPin,
  MousePointerClick,
  Package,
  Pause,
  Play,
  ReceiptText,
  RotateCw,
  ShieldCheck,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip } from "@/components/ui/tooltip";
import type { Formatter } from "@/hooks/use-format";
import { cn } from "@/lib/utils";
import { formatBytes, formatClock } from "./inbox-utils";

type ContentOf<T extends MessageContent["type"]> = Extract<MessageContent, { type: T }>;

export interface BubbleProps {
  message: Message;
  fmt: Formatter;
  /** First message of a run from the same sender (shows avatar/label). */
  groupStart: boolean;
  /** Last message of a run (shows meta row). */
  groupEnd: boolean;
  contactName: string;
  contactAvatar: string | null;
  onRetry?: (message: Message) => void;
  retrying?: boolean;
  onImageOpen?: (url: string) => void;
}

/** System / timeline line centered in the thread. */
function EventLine({ content, at, fmt }: { content: ContentOf<"event">; at: string; fmt: Formatter }) {
  const t = useTranslations("inbox.thread.events");
  const params = content.params ?? {};
  const key = content.event.replace(/\./g, "_");
  const label = t.has(key) ? t(key, params) : t("generic", { event: content.event.replace(/[._]/g, " ") });
  return (
    <div className="my-2 flex items-center gap-3 px-2" role="note">
      <span className="h-px flex-1 bg-line-subtle" />
      <span className="inline-flex max-w-[80%] items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1 text-11 text-fg-secondary">
        <span className="truncate">{label}</span>
        <span className="text-fg-tertiary tabular">· {fmt.time(at)}</span>
      </span>
      <span className="h-px flex-1 bg-line-subtle" />
    </div>
  );
}

export function MessageBubble({ message: m, fmt, groupStart, groupEnd, contactName, contactAvatar, onRetry, retrying, onImageOpen }: BubbleProps) {
  const t = useTranslations("inbox.thread");

  if (m.content.type === "event" || m.senderType === "system") {
    if (m.content.type === "event") return <EventLine content={m.content} at={m.sentAt} fmt={fmt} />;
    return (
      <div className="my-2 flex justify-center px-2">
        <span className="max-w-[80%] rounded-full bg-muted px-3 py-1 text-center text-11 text-fg-secondary">{m.text ?? ""}</span>
      </div>
    );
  }

  const inbound = m.direction === "inbound";
  const isAi = m.senderType === "ai";
  const failed = m.deliveryStatus === "failed";

  const bubbleTone = inbound
    ? "bg-surface border border-line text-fg"
    : isAi
      ? "bg-ai-subtle border border-ai/20 text-fg"
      : "bg-brand text-fg-on-brand";

  const radius = inbound
    ? cn("rounded-2xl", !groupStart && "rounded-ss-md", !groupEnd && "rounded-es-md")
    : cn("rounded-2xl", !groupStart && "rounded-se-md", !groupEnd && "rounded-ee-md");

  const senderLabel = inbound ? null : isAi ? t("senderAi") : (m.sender?.name ?? t("senderAgent"));

  return (
    <div className={cn("flex w-full gap-2 px-1", inbound ? "justify-start" : "justify-end", groupStart ? "mt-3" : "mt-0.5")}>
      {inbound ? (
        <div className="w-8 shrink-0 self-end">{groupEnd ? <Avatar name={contactName} src={contactAvatar} size="sm" /> : null}</div>
      ) : null}

      <div className={cn("flex max-w-[85%] min-w-0 flex-col gap-1 sm:max-w-[72%]", inbound ? "items-start" : "items-end")}>
        {groupStart && senderLabel ? (
          <span className={cn("flex items-center gap-1 px-1 text-11 font-medium", isAi ? "text-ai-text" : "text-fg-tertiary")}>
            {isAi ? <Sparkles className="size-3" /> : null}
            {senderLabel}
          </span>
        ) : null}

        <div className={cn("relative min-w-0 overflow-hidden shadow-xs", radius, bubbleTone, failed && "ring-1 ring-danger/50")}>
          <Content content={m.content} fallbackText={m.text} fmt={fmt} outboundAgent={!inbound && !isAi} onImageOpen={onImageOpen} />
        </div>

        {m.content.type === "text" && m.content.quickReplies && m.content.quickReplies.length > 0 ? (
          <div className={cn("flex flex-wrap gap-1.5", inbound ? "justify-start" : "justify-end")}>
            {m.content.quickReplies.map((q, i) => (
              <span key={`${q.payload}-${i}`} className="inline-flex h-7 items-center rounded-full border border-brand/40 bg-surface px-3 text-xs font-medium text-brand-text">
                {q.title}
              </span>
            ))}
          </div>
        ) : null}

        {groupEnd || failed || m.deliveryStatus === "unknown" ? (
          <div className={cn("flex items-center gap-1.5 px-1 text-11 text-fg-tertiary", inbound ? "flex-row" : "flex-row-reverse")}>
            {!inbound ? <DeliveryTicks status={m.deliveryStatus} /> : null}
            <time dateTime={m.sentAt} className="tabular">
              {fmt.time(m.sentAt)}
            </time>
            {isAi && m.ai ? <AiWhy message={m} fmt={fmt} /> : null}
          </div>
        ) : null}

        {failed ? (
          <div className="flex max-w-full items-center gap-2 rounded-md bg-danger-subtle px-2 py-1 text-11 text-danger-text">
            <AlertTriangle className="size-3.5 shrink-0" />
            <span className="min-w-0 truncate">{failureText(t, m.error)}</span>
            {onRetry ? (
              <Button size="xs" variant="danger-ghost" className="h-6 px-1.5" onClick={() => onRetry(m)} loading={retrying} leftIcon={<RotateCw />}>
                {t("retry")}
              </Button>
            ) : null}
          </div>
        ) : m.deliveryStatus === "unknown" ? (
          <div className="flex items-center gap-1.5 rounded-md bg-warning-subtle px-2 py-1 text-11 text-warning-text">
            <HelpCircle className="size-3.5" />
            {t("unknownDelivery")}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function DeliveryTicks({ status }: { status: Message["deliveryStatus"] }) {
  const t = useTranslations("inbox.thread.delivery");
  const icon =
    status === "pending" || status === "queued" ? (
      <Clock className="size-3.5" />
    ) : status === "sent" ? (
      <Check className="size-3.5" />
    ) : status === "delivered" ? (
      <CheckCheck className="size-3.5" />
    ) : status === "read" ? (
      <CheckCheck className="size-3.5 text-brand-text" />
    ) : status === "failed" ? (
      <AlertTriangle className="size-3.5 text-danger-text" />
    ) : (
      <HelpCircle className="size-3.5 text-warning-text" />
    );
  return (
    <Tooltip content={t(status)}>
      <span className="inline-flex" aria-label={t(status)} role="img">
        {icon}
      </span>
    </Tooltip>
  );
}

/** "Why did the AI say this?" popover: model, confidence, tools, sources, verifier. */
function AiWhy({ message, fmt }: { message: Message; fmt: Formatter }) {
  const t = useTranslations("inbox.thread.aiWhy");
  const ai = message.ai;
  if (!ai) return null;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 font-medium text-ai-text hover:bg-ai-subtle focus-visible:shadow-focus focus-visible:outline-none">
          <Bot className="size-3" />
          {t("trigger")}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center gap-2 border-b border-line px-4 py-3">
          <span className="flex size-7 items-center justify-center rounded-lg bg-ai-subtle text-ai-text">
            <Sparkles className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-fg">{t("title")}</p>
            <p className="truncate font-mono text-11 text-fg-tertiary">{ai.model}</p>
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-3 px-4 py-3 text-13">
          <div>
            <dt className="text-11 text-fg-tertiary">{t("confidence")}</dt>
            <dd className="font-medium text-fg tabular">{ai.confidence === null ? "—" : fmt.percent(ai.confidence, { ratio: true })}</dd>
          </div>
          <div>
            <dt className="text-11 text-fg-tertiary">{t("latency")}</dt>
            <dd className="font-medium text-fg tabular">{ai.latencyMs === null ? "—" : fmt.duration(ai.latencyMs, { withSeconds: true })}</dd>
          </div>
        </dl>
        {ai.verifier ? (
          <div className={cn("mx-4 mb-3 flex items-start gap-2 rounded-lg px-3 py-2 text-xs", ai.verifier.passed ? "bg-success-subtle text-success-text" : "bg-warning-subtle text-warning-text")}>
            {ai.verifier.passed ? <ShieldCheck className="mt-0.5 size-3.5 shrink-0" /> : <ShieldAlert className="mt-0.5 size-3.5 shrink-0" />}
            <div className="min-w-0">
              <p className="font-medium">{ai.verifier.passed ? t("verifierPassed") : t("verifierIssues")}</p>
              {ai.verifier.issues.length > 0 ? (
                <ul className="mt-1 list-disc ps-4">
                  {ai.verifier.issues.map((issue, i) => (
                    <li key={i}>{issue}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          </div>
        ) : null}
        {ai.toolCalls.length > 0 ? (
          <div className="border-t border-line px-4 py-3">
            <p className="mb-1.5 text-11 font-medium text-fg-tertiary">{t("tools")}</p>
            <div className="flex flex-wrap gap-1">
              {ai.toolCalls.map((c, i) => (
                <Badge key={i} size="sm" tone={c.ok ? "neutral" : "danger"} className="font-mono">
                  {c.name}
                </Badge>
              ))}
            </div>
          </div>
        ) : null}
        {ai.sources.length > 0 ? (
          <div className="border-t border-line px-4 py-3">
            <p className="mb-1.5 text-11 font-medium text-fg-tertiary">{t("sources")}</p>
            <ul className="flex flex-col gap-1 text-xs text-fg-secondary">
              {ai.sources.map((s, i) => (
                <li key={i} className="flex items-center gap-1.5">
                  {s.kind === "product" ? <Package className="size-3 shrink-0" /> : <FileText className="size-3 shrink-0" />}
                  <span className="truncate">{s.title ?? s.id}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

function Content({
  content,
  fallbackText,
  fmt,
  outboundAgent,
  onImageOpen,
}: {
  content: MessageContent;
  fallbackText: string | null;
  fmt: Formatter;
  outboundAgent: boolean;
  onImageOpen?: (url: string) => void;
}) {
  const t = useTranslations("inbox.thread.content");
  const textCls = "whitespace-pre-wrap break-words px-3.5 py-2 text-sm leading-relaxed";

  switch (content.type) {
    case "text":
      return <p className={textCls}>{content.text}</p>;

    case "media":
      return (
        <div className="flex flex-col">
          <Attachments attachments={content.attachments} outboundAgent={outboundAgent} onImageOpen={onImageOpen} />
          {content.text ? <p className={textCls}>{content.text}</p> : null}
        </div>
      );

    case "products":
      return (
        <div className="flex flex-col gap-2 p-2">
          {content.text ? <p className={cn(textCls, "px-1.5 py-1")}>{content.text}</p> : null}
          <div className="flex snap-x gap-2 overflow-x-auto pb-1">
            {content.products.map((p) => (
              <div key={`${p.productId}-${p.variantId ?? ""}`} className="w-44 shrink-0 snap-start overflow-hidden rounded-xl border border-line bg-surface text-fg">
                <div className="aspect-[4/3] bg-muted">
                  {p.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.imageUrl} alt={p.title} className="size-full object-cover" loading="lazy" />
                  ) : (
                    <div className="flex size-full items-center justify-center text-fg-tertiary">
                      <Package className="size-6" />
                    </div>
                  )}
                </div>
                <div className="flex flex-col gap-0.5 p-2.5">
                  <p className="line-clamp-2 text-13 font-medium">{p.title}</p>
                  {p.subtitle ? <p className="truncate text-11 text-fg-tertiary">{p.subtitle}</p> : null}
                  <div className="mt-1 flex items-center justify-between gap-1">
                    <span className="text-13 font-semibold tabular">{fmt.bdt(p.priceMinor)}</span>
                    <Badge size="sm" tone={p.inStock ? "success" : "danger"}>
                      {p.inStock ? t("inStock") : t("outOfStock")}
                    </Badge>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      );

    case "order_confirmation":
      return (
        <div className="flex w-72 max-w-full flex-col">
          <div className="flex items-center gap-2.5 border-b border-line/60 bg-surface/60 px-3.5 py-2.5 text-fg">
            <span className="flex size-8 items-center justify-center rounded-lg bg-brand-subtle text-brand-text">
              <ReceiptText className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-13 font-semibold">{content.confirmed ? t("orderConfirmed") : t("orderDraft")}</p>
              <p className="font-mono text-11 text-fg-tertiary">#{content.orderNumber}</p>
            </div>
            <Badge size="sm" tone={content.confirmed ? "success" : "warning"}>
              {content.confirmed ? t("confirmed") : t("awaiting")}
            </Badge>
          </div>
          <p className={cn(textCls, "text-fg")}>{content.text}</p>
          <div className="flex items-center justify-between gap-2 border-t border-line/60 bg-surface/60 px-3.5 py-2 text-fg">
            <span className="text-11 text-fg-tertiary">{t("totalCod")}</span>
            <span className="text-sm font-semibold tabular">{fmt.bdt(content.totalMinor)}</span>
          </div>
          <Link
            href={`/orders/${content.orderId}`}
            className="flex items-center justify-center gap-1.5 border-t border-line/60 bg-surface px-3 py-2 text-xs font-medium text-fg-link hover:bg-hover"
          >
            {t("viewOrder")}
            <ExternalLink className="size-3" />
          </Link>
        </div>
      );

    case "postback":
      return (
        <p className={cn(textCls, "flex items-center gap-1.5")}>
          <MousePointerClick className="size-3.5 shrink-0 opacity-70" />
          <span>{t("tapped", { title: content.title })}</span>
        </p>
      );

    case "location":
      return (
        <a
          href={`https://www.google.com/maps?q=${content.latitude},${content.longitude}`}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(textCls, "flex items-center gap-2 hover:underline")}
        >
          <MapPin className="size-4 shrink-0" />
          <span>{content.label ?? t("location")}</span>
          <ExternalLink className="size-3 opacity-70" />
        </a>
      );

    case "template":
      return (
        <div className="flex flex-col">
          <span className="flex items-center gap-1.5 px-3.5 pt-2 text-11 font-medium opacity-80">
            <FileText className="size-3" />
            {t("template", { name: content.name })}
          </span>
          <p className={textCls}>{content.text ?? fallbackText ?? ""}</p>
        </div>
      );

    case "unsupported":
      return (
        <p className={cn(textCls, "italic opacity-80")}>
          {content.text ?? fallbackText ?? t("unsupported", { type: content.providerType })}
        </p>
      );

    case "event":
      return null;
  }
}

function Attachments({ attachments, outboundAgent, onImageOpen }: { attachments: Attachment[]; outboundAgent: boolean; onImageOpen?: (url: string) => void }) {
  const t = useTranslations("inbox.thread.content");
  const images = attachments.filter((a) => a.kind === "image" || a.kind === "sticker");
  const others = attachments.filter((a) => a.kind !== "image" && a.kind !== "sticker");
  return (
    <div className="flex flex-col gap-1 p-1">
      {images.length > 0 ? (
        <div className={cn("grid gap-1", images.length > 1 ? "grid-cols-2" : "grid-cols-1")}>
          {images.map((a, i) =>
            a.url ? (
              <button
                key={`${a.mediaAssetId ?? a.url}-${i}`}
                type="button"
                onClick={() => a.url && onImageOpen?.(a.url)}
                className={cn("overflow-hidden rounded-xl bg-muted focus-visible:shadow-focus focus-visible:outline-none", a.kind === "sticker" && "bg-transparent")}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={a.url}
                  alt={a.fileName ?? t("image")}
                  loading="lazy"
                  className={cn("max-h-72 w-full object-cover", a.kind === "sticker" && "max-h-32 w-auto object-contain", images.length > 1 && "aspect-square")}
                />
              </button>
            ) : (
              <div key={i} className="flex aspect-[4/3] w-56 max-w-full flex-col items-center justify-center gap-1 rounded-xl bg-muted text-11 text-fg-tertiary">
                <ImageOff className="size-5" />
                {t("mediaProcessing")}
              </div>
            ),
          )}
        </div>
      ) : null}
      {others.map((a, i) =>
        a.kind === "audio" ? (
          <VoiceNote key={i} attachment={a} outboundAgent={outboundAgent} />
        ) : a.kind === "video" && a.url ? (
          <video key={i} src={a.url} controls preload="metadata" className="max-h-72 w-full rounded-xl bg-black" />
        ) : (
          <a
            key={i}
            href={a.url ?? undefined}
            target="_blank"
            rel="noopener noreferrer"
            aria-disabled={!a.url}
            className={cn(
              "flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-13",
              outboundAgent ? "bg-white/10 hover:bg-white/15" : "bg-muted hover:bg-hover",
              !a.url && "pointer-events-none opacity-70",
            )}
          >
            <FileText className="size-5 shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{a.fileName ?? t("file")}</span>
              <span className="block text-11 opacity-70">{a.url ? (formatBytes(a.sizeBytes) ?? a.mimeType ?? "") : t("mediaProcessing")}</span>
            </span>
          </a>
        ),
      )}
    </div>
  );
}

/** Voice note with play/pause, progress and the Bangla transcription beneath. */
function VoiceNote({ attachment: a, outboundAgent }: { attachment: Attachment; outboundAgent: boolean }) {
  const t = useTranslations("inbox.thread.content");
  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = React.useState(false);
  const [progress, setProgress] = React.useState(0);
  const [duration, setDuration] = React.useState(a.durationSec ?? 0);

  const toggle = () => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) void el.play();
    else el.pause();
  };

  // Static pseudo-waveform derived from the asset id so it is stable per message.
  const bars = React.useMemo(() => {
    const seed = a.mediaAssetId ?? a.url ?? "voice";
    let h = 0;
    return Array.from({ length: 28 }, (_, i) => {
      h = (h * 31 + seed.charCodeAt(i % seed.length)) >>> 0;
      return 30 + (h % 70);
    });
  }, [a.mediaAssetId, a.url]);

  return (
    <div className="flex w-72 max-w-full flex-col gap-2 px-2.5 py-2">
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={toggle}
          disabled={!a.url}
          aria-label={playing ? t("pause") : t("play")}
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-full transition-colors disabled:opacity-50",
            outboundAgent ? "bg-white text-brand" : "bg-brand text-white hover:bg-brand-hover",
          )}
        >
          {playing ? <Pause className="size-4" /> : <Play className="size-4 translate-x-px" />}
        </button>
        <div className="flex h-8 flex-1 items-center gap-[2px]" aria-hidden>
          {bars.map((h, i) => (
            <span
              key={i}
              className={cn(
                "w-[3px] rounded-full",
                i / bars.length <= progress ? (outboundAgent ? "bg-white" : "bg-brand") : outboundAgent ? "bg-white/40" : "bg-fg-tertiary/40",
              )}
              style={{ height: `${h}%` }}
            />
          ))}
        </div>
        <span className="text-11 tabular opacity-80">{formatClock(playing || progress > 0 ? duration * progress : duration)}</span>
        {a.url ? (
          <audio
            ref={audioRef}
            src={a.url}
            preload="metadata"
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => {
              setPlaying(false);
              setProgress(0);
            }}
            onLoadedMetadata={(e) => {
              const d = e.currentTarget.duration;
              if (Number.isFinite(d) && d > 0) setDuration(d);
            }}
            onTimeUpdate={(e) => {
              const el = e.currentTarget;
              if (el.duration > 0) setProgress(el.currentTime / el.duration);
            }}
          />
        ) : null}
      </div>
      {a.transcript ? (
        <div className={cn("rounded-lg px-2.5 py-1.5 text-13 leading-relaxed", outboundAgent ? "bg-white/10" : "bg-ai-subtle/70")}>
          <span className={cn("mb-0.5 flex items-center gap-1 text-11 font-medium", outboundAgent ? "opacity-80" : "text-ai-text")}>
            <Sparkles className="size-3" />
            {t("transcript")}
          </span>
          <p className="whitespace-pre-wrap break-words">{a.transcript}</p>
        </div>
      ) : a.transcript === null ? (
        <p className="px-1 text-11 italic opacity-70">{t("noTranscript")}</p>
      ) : null}
    </div>
  );
}

/** Known failure codes get a translated reason; Meta codes (e.g. `meta:10/2018278`) fall back to the raw message. */
function failureText(t: ReturnType<typeof useTranslations<"inbox.thread">>, error: { code: string; message: string } | null): string {
  if (!error) return t("failed");
  const key = `failureCodes.${error.code}` as "failureCodes.AI_PAUSED";
  if (error.code && t.has(key)) return t("failedWithReason", { reason: t(key) });
  return error.message ? t("failedWithReason", { reason: error.message }) : t("failed");
}
