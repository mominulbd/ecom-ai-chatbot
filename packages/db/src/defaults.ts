import { sql } from "drizzle-orm";
import type { CommentReplyDmPlaybookConfig, Guardrails, WelcomePlaybookConfig } from "@ecom/contracts";
import type { Tx } from "./client.js";
import { aiSettings, deliveryZones, playbooks, workspaceSequences } from "./schema/index.js";

export const DEFAULT_GUARDRAILS: Guardrails = {
  allowedTopics: [],
  blockedTopics: [],
  hidePricesInComments: true,
  maxDiscountPercent: 0,
  handoffKeywords: ["agent", "manush", "মানুষ", "human"],
  humanApprovalAboveMinor: null,
  escalation: "balanced",
};

export const defaultDisclosure = (businessName: string) =>
  `আমি ${businessName}-এর AI সহকারী। যেকোনো সময় "agent" লিখে মানুষের সাথে কথা বলতে পারেন।`;

export const DEFAULT_WELCOME: WelcomePlaybookConfig = {
  message: "আসসালামু আলাইকুম {{name}}! {{business}}-এ আপনাকে স্বাগতম। কীভাবে সাহায্য করতে পারি?",
  quickReplies: [
    { title: "প্রোডাক্ট দেখুন", payload: "SHOW_PRODUCTS" },
    { title: "ডেলিভারি চার্জ", payload: "DELIVERY_CHARGE" },
    { title: "অর্ডার করতে চাই", payload: "ORDER" },
  ],
  channels: ["messenger", "instagram", "whatsapp"],
  aiContinues: true,
};

export const DEFAULT_COMMENT_REPLY_DM: CommentReplyDmPlaybookConfig = {
  triggerKeywords: [],
  postScope: { type: "all" },
  publicReplies: ["ইনবক্স চেক করুন, বিস্তারিত পাঠিয়েছি ✅", "আপনাকে ইনবক্সে মেসেজ দিয়েছি, দেখে নিন 😊", "ধন্যবাদ! বিস্তারিত ইনবক্সে জানিয়েছি।"],
  aiPublicReply: false,
  privateMessage: "আসসালামু আলাইকুম! আপনার কমেন্টের জন্য ধন্যবাদ। কোন প্রোডাক্টটি সম্পর্কে জানতে চান?",
  aiPrivateReply: true,
  hideComment: false,
  channels: ["fb_comments", "instagram"],
};

/** Default delivery charges in poisha: ৳70 inside Dhaka, ৳130 outside. */
export const DEFAULT_DELIVERY = {
  insideDhakaMinor: 7_000,
  outsideDhakaMinor: 13_000,
} as const;

/** First order number is ORDER_SEQUENCE_START + 1 = 1001. */
export const ORDER_SEQUENCE_START = 1000;

/**
 * Creates per-workspace defaults: ai_settings, delivery zones, playbooks (disabled), order sequence.
 * Call inside withWorkspace(...) right after creating the workspace. Idempotent.
 */
export async function ensureWorkspaceDefaults(tx: Tx, workspaceId: string, businessName: string, businessType: string | null = null): Promise<void> {
  await tx
    .insert(aiSettings)
    .values({
      workspaceId,
      businessName,
      businessType,
      disclosureText: defaultDisclosure(businessName),
      guardrails: DEFAULT_GUARDRAILS,
    })
    .onConflictDoNothing();

  await tx
    .insert(deliveryZones)
    .values([
      { workspaceId, kind: "inside_dhaka", name: "ঢাকার ভিতরে", chargeMinor: DEFAULT_DELIVERY.insideDhakaMinor, minDays: 1, maxDays: 2 },
      { workspaceId, kind: "outside_dhaka", name: "ঢাকার বাইরে", chargeMinor: DEFAULT_DELIVERY.outsideDhakaMinor, minDays: 2, maxDays: 4 },
    ])
    .onConflictDoNothing();

  await tx
    .insert(playbooks)
    .values([
      { workspaceId, key: "welcome", enabled: false, config: DEFAULT_WELCOME as unknown as Record<string, unknown> },
      { workspaceId, key: "comment_reply_dm", enabled: false, config: DEFAULT_COMMENT_REPLY_DM as unknown as Record<string, unknown> },
    ])
    .onConflictDoNothing();

  await tx.insert(workspaceSequences).values({ workspaceId, name: "order", value: ORDER_SEQUENCE_START }).onConflictDoNothing();
}

/** Atomically increments and returns the next value of a per-workspace sequence (row-locked). */
export async function nextSequenceValue(tx: Tx, workspaceId: string, name: string, start = 0): Promise<number> {
  const rows = await tx.execute<{ value: string | number }>(sql`
    insert into workspace_sequences (workspace_id, name, value)
    values (${workspaceId}, ${name}, ${start + 1})
    on conflict (workspace_id, name) do update set value = workspace_sequences.value + 1
    returning value
  `);
  const first = (rows as unknown as Array<{ value: string | number }>)[0];
  if (!first) throw new Error("sequence increment failed");
  return Number(first.value);
}
