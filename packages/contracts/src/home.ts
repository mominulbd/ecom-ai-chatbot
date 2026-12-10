import { z } from "zod";
import { DateRangeQuery, Id, IsoDate, IsoDateTime, LocalizedText, MoneyMinor } from "./common.js";

/* ----------------------------------- Home ---------------------------------- */

export const KpiRange = z.enum(["today", "7d", "30d"]);
export type KpiRange = z.infer<typeof KpiRange>;

export const KpiValue = z.object({
  value: z.number(),
  /** Change vs the previous period of the same length, percent (null when no baseline). */
  changePct: z.number().nullable(),
  /** Daily series for sparklines (Asia/Dhaka days). */
  series: z.array(z.object({ date: IsoDate, value: z.number() })),
});
export type KpiValue = z.infer<typeof KpiValue>;

/** GET /home/kpis?range= — the 4 L1 tiles. */
export const HomeKpisQuery = z.object({ range: KpiRange.default("today") });
export const HomeKpis = z.object({
  range: KpiRange,
  conversations: KpiValue,
  /** 0..100 share of conversations fully handled by AI (no human message). */
  aiHandledPct: KpiValue,
  /** Current count (not a range metric). */
  waitingOnHuman: z.object({ value: z.number().int(), oldestWaitingSince: IsoDateTime.nullable() }),
  orders: KpiValue.extend({ valueMinor: MoneyMinor }),
  aiRepliesToday: z.number().int(),
});
export type HomeKpis = z.infer<typeof HomeKpis>;

export const SetupStepKey = z.enum([
  "create_workspace",
  "connect_facebook",
  "connect_instagram",
  "connect_whatsapp",
  "add_products",
  "set_delivery_zones",
  "configure_ai",
  "add_knowledge",
  "test_in_lab",
  "invite_team",
]);
export type SetupStepKey = z.infer<typeof SetupStepKey>;

/** GET /home/setup — onboarding checklist. */
export const SetupChecklist = z.object({
  steps: z.array(
    z.object({
      key: SetupStepKey,
      done: z.boolean(),
      optional: z.boolean(),
      /** Tutorial slug to show "▶ দেখুন কীভাবে". */
      tutorialSlug: z.string().nullable(),
    }),
  ),
  completed: z.number().int(),
  total: z.number().int(),
});
export type SetupChecklist = z.infer<typeof SetupChecklist>;

/* -------------------------------- Tutorials -------------------------------- */

export const TutorialCategory = z.enum([
  "getting_started",
  "channels",
  "ai_assistant",
  "products",
  "orders_delivery",
  "team_inbox",
  "automations",
  "troubleshooting",
]);
export type TutorialCategory = z.infer<typeof TutorialCategory>;

export const Tutorial = z.object({
  id: Id,
  slug: z.string(),
  title: LocalizedText,
  description: LocalizedText,
  category: TutorialCategory,
  videoProvider: z.enum(["youtube", "bunny", "url"]),
  /** Embed/stream URL. */
  videoUrl: z.string(),
  thumbnailUrl: z.string().nullable(),
  durationSec: z.number().int(),
  position: z.number().int(),
  placementKey: z.string().nullable(),
  isNew: z.boolean(),
});
export type Tutorial = z.infer<typeof Tutorial>;

/** GET /tutorials (published only). */
export const TutorialsResponse = z.object({ items: z.array(Tutorial) });
export type TutorialsResponse = z.infer<typeof TutorialsResponse>;

/* ---------------------------------- Usage ---------------------------------- */

/** GET /usage — AI replies per day (counting only in L1; no limits enforced). */
export const UsageQuery = DateRangeQuery;
export type UsageQuery = z.infer<typeof UsageQuery>;
export const UsageSummary = z.object({
  from: IsoDate,
  to: IsoDate,
  totals: z.object({ aiReplies: z.number().int(), messagesIn: z.number().int(), messagesOut: z.number().int() }),
  daily: z.array(z.object({ date: IsoDate, aiReplies: z.number().int(), messagesIn: z.number().int(), messagesOut: z.number().int() })),
});
export type UsageSummary = z.infer<typeof UsageSummary>;

/** GET /feature-flags — effective flags for the current workspace (UI gating). */
export const EffectiveFlagsResponse = z.object({ flags: z.record(z.string(), z.boolean()) });
export type EffectiveFlagsResponse = z.infer<typeof EffectiveFlagsResponse>;
