import { cn } from "@/lib/utils";

/**
 * Official channel marks (Simple Icons paths, 24×24). Never recolour them or put text on channel colours.
 * `variant="logo"`  → the mark in its brand colour.
 * `variant="badge"` → white mark on a brand-coloured circle (avatar corner badges, list chips).
 */
export type ChannelKind = "messenger" | "facebook" | "instagram" | "whatsapp" | "tiktok";

const PATHS: Record<ChannelKind, string> = {
  messenger:
    "M.001 11.639C.001 4.949 5.241 0 12.001 0S24 4.95 24 11.639c0 6.689-5.24 11.638-12 11.638-1.21 0-2.38-.16-3.47-.46a.96.96 0 0 0-.64.05l-2.39 1.05a.96.96 0 0 1-1.35-.85l-.07-2.14a.97.97 0 0 0-.32-.68A11.39 11.39 0 0 1 .002 11.64zm8.32-2.19-3.52 5.6c-.35.53.32 1.139.82.75l3.79-2.87c.26-.2.6-.2.87 0l2.8 2.1c.84.63 2.04.4 2.6-.48l3.52-5.6c.35-.53-.32-1.13-.82-.75l-3.79 2.87c-.25.2-.6.2-.86 0l-2.8-2.1a1.8 1.8 0 0 0-2.61.48z",
  facebook:
    "M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z",
  instagram:
    "M7.03.084c-1.277.06-2.149.264-2.911.563-.789.308-1.458.72-2.123 1.388-.665.668-1.075 1.337-1.38 2.127-.296.764-.496 1.637-.552 2.914-.056 1.278-.069 1.688-.063 4.947.006 3.259.021 3.667.083 4.947.061 1.277.264 2.148.563 2.911.308.789.72 1.457 1.388 2.123.668.665 1.337 1.074 2.129 1.38.763.295 1.636.496 2.913.552 1.277.056 1.688.069 4.946.063 3.258-.006 3.668-.021 4.948-.081 1.28-.061 2.147-.265 2.91-.563.789-.309 1.458-.72 2.123-1.388.665-.668 1.074-1.338 1.379-2.129.296-.763.497-1.636.552-2.912.056-1.281.069-1.69.063-4.948-.006-3.258-.021-3.667-.082-4.947-.06-1.28-.264-2.149-.563-2.912-.308-.789-.72-1.457-1.388-2.123C21.298 1.33 20.628.921 19.838.617 19.074.321 18.202.12 16.924.065 15.647.009 15.236-.005 11.977.001 8.718.008 8.31.022 7.03.084m.14 21.693c-1.17-.051-1.805-.245-2.229-.408-.561-.216-.96-.477-1.382-.895-.422-.418-.681-.819-.9-1.378-.164-.423-.362-1.058-.417-2.228-.06-1.264-.072-1.644-.079-4.848-.007-3.204.005-3.583.061-4.848.05-1.169.246-1.805.408-2.228.216-.561.476-.96.895-1.382.419-.422.818-.681 1.378-.9.423-.165 1.058-.361 2.227-.417 1.266-.06 1.645-.072 4.848-.079 3.203-.007 3.584.005 4.85.061 1.169.051 1.805.244 2.228.408.561.216.96.475 1.382.895.422.419.682.818.901 1.379.165.422.361 1.056.417 2.226.06 1.266.074 1.645.079 4.848.006 3.203-.005 3.583-.061 4.848-.051 1.17-.245 1.806-.408 2.23-.216.56-.476.96-.896 1.381-.419.422-.818.681-1.378.9-.422.165-1.058.362-2.226.418-1.266.059-1.645.072-4.85.079-3.204.007-3.582-.006-4.848-.061M16.953 5.586A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.442M5.839 12.012a6.161 6.161 0 1 0 12.323-.024 6.161 6.161 0 0 0-12.323.024M8 12.008A4 4 0 1 1 12.008 16 4 4 0 0 1 8 12.008",
  whatsapp:
    "M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z",
  tiktok:
    "M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z",
};

const TEXT_COLOR: Record<ChannelKind, string> = {
  messenger: "text-ch-messenger",
  facebook: "text-ch-facebook",
  instagram: "text-ch-instagram",
  whatsapp: "text-ch-whatsapp",
  tiktok: "text-ch-tiktok",
};

const BG_COLOR: Record<ChannelKind, string> = {
  messenger: "bg-ch-messenger",
  facebook: "bg-ch-facebook",
  instagram: "bg-[linear-gradient(45deg,#f9ce34,#ee2a7b_55%,#6228d7)]",
  whatsapp: "bg-ch-whatsapp",
  tiktok: "bg-black ring-1 ring-white/10",
};

export const CHANNEL_LABEL: Record<ChannelKind, string> = {
  messenger: "Messenger",
  facebook: "Facebook",
  instagram: "Instagram",
  whatsapp: "WhatsApp",
  tiktok: "TikTok",
};

/**
 * Maps API channel identifiers (e.g. "fb_messenger", "facebook_comment", "instagram_dm", "whatsapp")
 * onto a mark. Unknown values fall back to Messenger.
 */
export function toChannelKind(value: string | null | undefined): ChannelKind {
  const v = (value ?? "").toLowerCase();
  if (v.includes("whatsapp") || v === "wa") return "whatsapp";
  if (v.includes("instagram") || v.startsWith("ig")) return "instagram";
  if (v.includes("tiktok")) return "tiktok";
  if (v.includes("comment") || v === "facebook" || v === "fb_page" || v === "page") return "facebook";
  return "messenger";
}

export interface ChannelIconProps {
  channel: ChannelKind | (string & {});
  variant?: "logo" | "badge";
  /** Pixel size of the mark (logo) or the circle (badge). */
  size?: number;
  className?: string;
  /** Accessible label; omit when the channel name is shown next to it. */
  title?: string;
}

export function ChannelIcon({ channel, variant = "logo", size = 20, className, title }: ChannelIconProps) {
  const kind = (Object.hasOwn(PATHS, channel) ? channel : toChannelKind(channel)) as ChannelKind;
  const svg = (inner: number, cls: string) => (
    <svg
      viewBox="0 0 24 24"
      width={inner}
      height={inner}
      fill="currentColor"
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      className={cls}
    >
      {title ? <title>{title}</title> : null}
      <path d={PATHS[kind]} />
    </svg>
  );
  if (variant === "logo") return svg(size, cn("shrink-0", TEXT_COLOR[kind], className));
  return (
    <span
      className={cn("inline-flex shrink-0 items-center justify-center rounded-full text-white", BG_COLOR[kind], className)}
      style={{ width: size, height: size }}
    >
      {svg(Math.round(size * 0.58), "")}
    </span>
  );
}
