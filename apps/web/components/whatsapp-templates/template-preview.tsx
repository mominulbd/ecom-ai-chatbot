"use client";

import { Copy, ExternalLink, FileText, Image as ImageIcon, List, Phone, Play, Reply } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { useFormat } from "@/hooks/use-format";
import { cn } from "@/lib/utils";

/** Loose shape so the editor can preview half-written templates. */
export interface PreviewComponents {
  header?: { format: "TEXT" | "IMAGE" | "VIDEO" | "DOCUMENT"; text?: string; exampleUrl?: string | null } | null;
  body: { text: string };
  footer?: { text: string } | null;
  buttons?: Array<{ type: string; text: string }>;
}

export interface TemplatePreviewProps {
  components: PreviewComponents;
  /** Values for {{n}}: header[0], body[n-1]. Missing values show the placeholder chip. */
  values?: { header?: readonly string[]; body?: readonly string[] };
  /** Image shown in an IMAGE header (local object URL or sample URL). */
  headerMediaUrl?: string | null;
  /** Shown in the chat top bar. */
  businessName?: string;
  /** Formatted time in the bubble (defaults to the current time in the UI locale). */
  time?: string;
  className?: string;
  /** Compact: no phone chrome (pickers). */
  compact?: boolean;
}

const VAR_RE = /(\{\{\s*[^{}]*?\s*\}\})/g;

/** WhatsApp inline formatting: *bold*, _italic_, ~strike~, ```mono```. */
function formatInline(text: string, keyPrefix: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  const re = /(\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~|```[^`]+```)/g;
  let last = 0;
  let i = 0;
  for (const m of text.matchAll(re)) {
    const idx = m.index ?? 0;
    if (idx > last) out.push(text.slice(last, idx));
    const token = m[0];
    const key = `${keyPrefix}-${i++}`;
    if (token.startsWith("```")) out.push(<code key={key} className="font-mono text-[0.92em]">{token.slice(3, -3)}</code>);
    else if (token.startsWith("*")) out.push(<strong key={key} className="font-semibold">{token.slice(1, -1)}</strong>);
    else if (token.startsWith("_")) out.push(<em key={key}>{token.slice(1, -1)}</em>);
    else out.push(<s key={key}>{token.slice(1, -1)}</s>);
    last = idx + token.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** Text with variables replaced by values, or shown as highlighted chips when no value is set. */
export function TemplateText({ text, values, className }: { text: string; values?: readonly string[]; className?: string }) {
  const parts = text.split(VAR_RE);
  return (
    <span className={cn("whitespace-pre-wrap break-words", className)}>
      {parts.map((part, i) => {
        const m = /^\{\{\s*(\d+)\s*\}\}$/.exec(part);
        if (!m && !/^\{\{.*\}\}$/.test(part)) return <React.Fragment key={i}>{formatInline(part, `p${i}`)}</React.Fragment>;
        const value = m ? values?.[Number(m[1]) - 1] : undefined;
        if (value) {
          return (
            <span key={i} className="rounded-[3px] bg-brand-subtle/60 text-brand-text">
              {value}
            </span>
          );
        }
        return (
          <span key={i} className="rounded-[3px] bg-warning-subtle px-0.5 font-mono text-[0.88em] text-warning-text">
            {part.replace(/\s+/g, "")}
          </span>
        );
      })}
    </span>
  );
}

function buttonIcon(type: string) {
  switch (type) {
    case "URL":
      return <ExternalLink className="size-4" />;
    case "PHONE_NUMBER":
      return <Phone className="size-4" />;
    case "COPY_CODE":
    case "OTP":
      return <Copy className="size-4" />;
    default:
      return <Reply className="size-4" />;
  }
}

/** WhatsApp-style rendering of a template message (header, body, footer, buttons) on the chat wallpaper. */
export function TemplatePreview({ components, values, headerMediaUrl, businessName, time, className, compact }: TemplatePreviewProps) {
  const t = useTranslations("channels.templates.preview");
  const header = components.header ?? null;
  const buttons = (components.buttons ?? []).filter((b) => b.text.trim() || b.type === "COPY_CODE" || b.type === "OTP");
  const shown = buttons.length > 3 ? buttons.slice(0, 2) : buttons;
  const fmt = useFormat();
  // Set after mount so server and client render the same markup.
  const [clock, setClock] = React.useState<string | null>(null);
  React.useEffect(() => setClock(fmt.time(new Date())), [fmt]);
  const now = time ?? clock ?? "";
  const mediaUrl = headerMediaUrl ?? header?.exampleUrl ?? null;
  const empty = !components.body.text.trim() && !header && !components.footer;

  const bubble = (
    <div className="w-full max-w-[19rem]">
      <div className="relative rounded-lg rounded-ss-none bg-wa-bubble p-1 text-wa-text shadow-[0_1px_0.5px_rgb(11_20_26/0.13)]">
        <span aria-hidden className="absolute -start-2 top-0 h-3 w-2 bg-wa-bubble [clip-path:polygon(100%_0,0_0,100%_100%)] rtl:[clip-path:polygon(0_0,100%_0,0_100%)]" />
        {header?.format && header.format !== "TEXT" ? (
          <div className="mb-1 flex aspect-[1.91/1] items-center justify-center overflow-hidden rounded-md bg-wa-divider text-wa-meta">
            {header.format === "IMAGE" && mediaUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={mediaUrl} alt="" className="size-full object-cover" />
            ) : header.format === "VIDEO" ? (
              <span className="flex size-12 items-center justify-center rounded-full bg-black/40 text-white">
                <Play className="size-5 fill-current" />
              </span>
            ) : header.format === "DOCUMENT" ? (
              <span className="flex flex-col items-center gap-1 text-xs">
                <FileText className="size-8" />
                {t("document")}
              </span>
            ) : (
              <span className="flex flex-col items-center gap-1 text-xs">
                <ImageIcon className="size-8" />
                {t("image")}
              </span>
            )}
          </div>
        ) : null}
        <div className="px-1.5 pt-0.5 pb-0.5 text-[14.2px] leading-[19px]">
          {header?.format === "TEXT" && header.text ? (
            <p className="mb-1 font-semibold">
              <TemplateText text={header.text} values={values?.header} />
            </p>
          ) : null}
          {empty ? (
            <p className="text-wa-meta italic">{t("empty")}</p>
          ) : (
            <p>
              <TemplateText text={components.body.text} values={values?.body} />
            </p>
          )}
          {components.footer?.text ? <p className="mt-1 text-[13px] leading-[17px] text-wa-meta">{components.footer.text}</p> : null}
          <p className="-mt-0.5 text-end text-[11px] leading-4 text-wa-meta tabular">{now}</p>
        </div>
        {shown.length > 0 ? (
          <div className="mt-0.5 border-t border-wa-divider">
            {shown.map((b, i) => (
              <div
                key={`${b.type}-${i}`}
                className={cn("flex h-10 items-center justify-center gap-1.5 text-[14px] font-medium text-wa-link", i > 0 && "border-t border-wa-divider")}
              >
                {buttonIcon(b.type)}
                <span className="truncate">{b.text || t("copyCode")}</span>
              </div>
            ))}
            {buttons.length > 3 ? (
              <div className="flex h-10 items-center justify-center gap-1.5 border-t border-wa-divider text-[14px] font-medium text-wa-link">
                <List className="size-4" />
                {t("seeAll")}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );

  if (compact) return <div className={cn("rounded-xl bg-wa-wallpaper p-3 ps-5", className)}>{bubble}</div>;

  return (
    <div className={cn("overflow-hidden rounded-2xl border border-line shadow-sm", className)}>
      <div className="flex items-center gap-2.5 bg-ch-whatsapp px-3.5 py-2.5 text-white">
        <span className="flex size-8 items-center justify-center rounded-full bg-white/20 text-sm font-semibold">
          {(businessName ?? "W").slice(0, 1).toUpperCase()}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold leading-tight">{businessName ?? t("business")}</p>
          <p className="text-11 opacity-85">{t("businessAccount")}</p>
        </div>
      </div>
      <div className="min-h-64 bg-wa-wallpaper px-3 py-4 ps-5">
        <div className="mx-auto mb-3 w-fit rounded-md bg-wa-bubble/90 px-2.5 py-1 text-[11px] text-wa-meta shadow-xs">{t("today")}</div>
        {bubble}
      </div>
    </div>
  );
}
