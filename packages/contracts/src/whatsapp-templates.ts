import { z } from "zod";
import { Id, IsoDateTime } from "./common.js";

/**
 * WhatsApp message templates (research/05 §4). A merchant can message a WhatsApp customer outside the 24 h customer
 * service window only with a template Meta has APPROVED.
 *
 * `TemplateComponents` is OUR authoring shape (camelCase, examples inline). @ecom/channels converts it to and from
 * the Graph API `components` array. Pure helpers at the bottom (variables, rendering) are shared by the API,
 * the worker and the browser (live preview).
 */

/* --------------------------------- enums --------------------------------- */

export const WaTemplateCategory = z.enum(["MARKETING", "UTILITY", "AUTHENTICATION"]);
export type WaTemplateCategory = z.infer<typeof WaTemplateCategory>;

/** Meta template statuses (REINSTATED is stored as APPROVED). Mirrored by the `wa_template_status` pg enum. */
export const WaTemplateStatus = z.enum([
  "PENDING",
  "APPROVED",
  "REJECTED",
  "PAUSED",
  "DISABLED",
  "FLAGGED",
  "IN_APPEAL",
  "PENDING_DELETION",
  "DELETED",
  "ARCHIVED",
  "LIMIT_EXCEEDED",
]);
export type WaTemplateStatus = z.infer<typeof WaTemplateStatus>;

export const WaTemplateQuality = z.enum(["GREEN", "YELLOW", "RED", "UNKNOWN"]);
export type WaTemplateQuality = z.infer<typeof WaTemplateQuality>;

/** Meta language codes ("bn", "en_US"). Common choices for Bangladeshi merchants come first in the UI. */
export const WaTemplateLanguage = z.string().regex(/^[a-z]{2,3}(_[A-Z]{2})?$/, "invalid_language");
export const WA_TEMPLATE_LANGUAGES = ["bn", "en", "en_US", "en_GB", "hi", "ur", "ar"] as const;

/** Limits from Meta's template docs (Template fundamentals / components). */
export const WA_TEMPLATE_LIMITS = {
  nameMax: 512,
  headerTextMax: 60,
  bodyMax: 1024,
  footerMax: 60,
  buttonsMax: 10,
  quickReplyMax: 10,
  urlButtonsMax: 2,
  phoneButtonsMax: 1,
  buttonTextMax: 25,
  urlMax: 2000,
  phoneMax: 20,
  /** One send-time / example value (header values are capped at headerTextMax). */
  variableValueMax: 1024,
  /** Header media sample (uploaded to Meta with the Resumable Upload API). */
  headerMediaMaxBytes: { IMAGE: 5 * 1024 * 1024, VIDEO: 16 * 1024 * 1024, DOCUMENT: 100 * 1024 * 1024 },
} as const;

/* ------------------------------- components ------------------------------ */

const VARIABLE_RE = /\{\{\s*([^{}]*?)\s*\}\}/g;

/** Positional variable numbers in order of appearance (`{{1}}` -> 1). Non-numeric names are returned as NaN. */
export function templateVariables(text: string): number[] {
  const out: number[] = [];
  for (const m of text.matchAll(VARIABLE_RE)) out.push(/^\d+$/.test(m[1] ?? "") ? Number(m[1]) : Number.NaN);
  return out;
}

/** Number of distinct positional variables, or an error code when they are malformed / not sequential from 1. */
export function checkTemplateVariables(text: string): { count: number; error: string | null } {
  const vars = templateVariables(text);
  if (vars.some((n) => Number.isNaN(n))) return { count: 0, error: "variables_must_be_numbers" };
  const distinct = [...new Set(vars)].sort((a, b) => a - b);
  for (const [i, n] of distinct.entries()) if (n !== i + 1) return { count: distinct.length, error: "variables_not_sequential" };
  // Meta rejects stray braces such as "{{ name" or "{1}}".
  const stripped = text.replace(VARIABLE_RE, "");
  if (stripped.includes("{{") || stripped.includes("}}")) return { count: distinct.length, error: "variables_malformed" };
  return { count: distinct.length, error: null };
}

const MediaFormat = z.enum(["IMAGE", "VIDEO", "DOCUMENT"]);
export type WaTemplateMediaFormat = z.infer<typeof MediaFormat>;

export const WaTemplateHeader = z.discriminatedUnion("format", [
  z.object({
    format: z.literal("TEXT"),
    text: z.string().trim().min(1).max(WA_TEMPLATE_LIMITS.headerTextMax),
    /** Example for `{{1}}` (required when the header has a variable). */
    example: z.string().trim().max(WA_TEMPLATE_LIMITS.headerTextMax).nullable().default(null),
  }),
  z.object({
    format: MediaFormat,
    /** Our media asset used as the sample (create) and as the default header media when sending. */
    exampleMediaId: Id.nullable().default(null),
    /** Sample URL returned by Meta on sync (expiring; display only). */
    exampleUrl: z.string().nullable().default(null),
  }),
]);
export type WaTemplateHeader = z.infer<typeof WaTemplateHeader>;

export const WaTemplateBody = z.object({
  text: z.string().trim().min(1).max(WA_TEMPLATE_LIMITS.bodyMax),
  /** One example per variable, in order ({{1}} -> examples[0]). */
  examples: z.array(z.string().trim().min(1).max(WA_TEMPLATE_LIMITS.variableValueMax)).max(100).default([]),
});
export type WaTemplateBody = z.infer<typeof WaTemplateBody>;

export const WaTemplateFooter = z.object({ text: z.string().trim().min(1).max(WA_TEMPLATE_LIMITS.footerMax) });
export type WaTemplateFooter = z.infer<typeof WaTemplateFooter>;

const ButtonText = z.string().trim().min(1).max(WA_TEMPLATE_LIMITS.buttonTextMax);

export const WaTemplateButton = z.discriminatedUnion("type", [
  z.object({ type: z.literal("QUICK_REPLY"), text: ButtonText }),
  z.object({
    type: z.literal("URL"),
    text: ButtonText,
    /** https URL; may end with `{{1}}` (dynamic suffix filled in when sending). */
    url: z.string().trim().min(8).max(WA_TEMPLATE_LIMITS.urlMax),
    /** Example suffix for `{{1}}` (required when the URL is dynamic). */
    example: z.string().trim().max(WA_TEMPLATE_LIMITS.urlMax).nullable().default(null),
  }),
  z.object({
    type: z.literal("PHONE_NUMBER"),
    text: ButtonText,
    /** International format with country code, e.g. +8801712345678. */
    phoneNumber: z.string().trim().regex(/^\+?[1-9]\d{6,19}$/, "invalid_phone"),
  }),
  /** Authentication copy-code / one-tap button (synced from Meta; not created from our editor in L1). */
  z.object({ type: z.literal("OTP"), text: z.string().max(WA_TEMPLATE_LIMITS.buttonTextMax).default("Copy code"), otpType: z.string().default("COPY_CODE") }),
  /** Marketing copy-code button (coupon). */
  z.object({ type: z.literal("COPY_CODE"), text: z.string().max(WA_TEMPLATE_LIMITS.buttonTextMax).default("Copy code"), example: z.string().nullable().default(null) }),
]);
export type WaTemplateButton = z.infer<typeof WaTemplateButton>;

export function isDynamicUrl(url: string): boolean {
  return /\{\{\s*1\s*\}\}$/.test(url);
}

export const WaTemplateComponents = z.object({
  header: WaTemplateHeader.nullable().default(null),
  body: WaTemplateBody,
  footer: WaTemplateFooter.nullable().default(null),
  buttons: z.array(WaTemplateButton).max(WA_TEMPLATE_LIMITS.buttonsMax).default([]),
  /**
   * Parts of a synced template we cannot render or send (carousel, flow / catalog buttons, location header...).
   * A template with unsupported parts is listed but cannot be sent from the app.
   */
  unsupported: z.array(z.string()).default([]),
});
export type WaTemplateComponents = z.infer<typeof WaTemplateComponents>;

type Issue = { path: (string | number)[]; message: string };

/** Authoring rules Meta enforces at review time (rejections are slow: catch them before submitting). */
export function validateTemplateComponents(c: WaTemplateComponents, category: WaTemplateCategory | null = null): Issue[] {
  const issues: Issue[] = [];

  if (c.header?.format === "TEXT") {
    const v = checkTemplateVariables(c.header.text);
    if (v.error) issues.push({ path: ["header", "text"], message: v.error });
    else if (v.count > 1) issues.push({ path: ["header", "text"], message: "header_one_variable" });
    else if (v.count === 1 && !c.header.example) issues.push({ path: ["header", "example"], message: "example_required" });
  }

  const body = checkTemplateVariables(c.body.text);
  if (body.error) issues.push({ path: ["body", "text"], message: body.error });
  else {
    if (c.body.examples.length !== body.count) issues.push({ path: ["body", "examples"], message: "examples_count_mismatch" });
    const trimmed = c.body.text.trim();
    if (body.count > 0 && (/^\{\{\s*\d+\s*\}\}/.test(trimmed) || /\{\{\s*\d+\s*\}\}$/.test(trimmed))) {
      issues.push({ path: ["body", "text"], message: "variable_at_edge" });
    }
    if (/\{\{\s*\d+\s*\}\}\s*\{\{\s*\d+\s*\}\}/.test(trimmed)) issues.push({ path: ["body", "text"], message: "adjacent_variables" });
    // Meta's "too many variables for the message length" heuristic: keep roughly 3+ words per variable.
    const words = trimmed.replace(VARIABLE_RE, " ").split(/\s+/).filter(Boolean).length;
    if (body.count > 0 && words < body.count * 2) issues.push({ path: ["body", "text"], message: "too_many_variables" });
  }

  if (c.footer && templateVariables(c.footer.text).length > 0) issues.push({ path: ["footer", "text"], message: "footer_no_variables" });

  const buttons = c.buttons;
  const count = (t: WaTemplateButton["type"]) => buttons.filter((b) => b.type === t).length;
  if (count("QUICK_REPLY") > WA_TEMPLATE_LIMITS.quickReplyMax) issues.push({ path: ["buttons"], message: "too_many_quick_replies" });
  if (count("URL") > WA_TEMPLATE_LIMITS.urlButtonsMax) issues.push({ path: ["buttons"], message: "too_many_url_buttons" });
  if (count("PHONE_NUMBER") > WA_TEMPLATE_LIMITS.phoneButtonsMax) issues.push({ path: ["buttons"], message: "too_many_phone_buttons" });
  // Quick replies must be grouped together (all before or all after the call-to-action buttons).
  const kinds = buttons.map((b) => (b.type === "QUICK_REPLY" ? "q" : "c")).join("").replace(/(.)\1+/g, "$1");
  if (kinds.length > 2) issues.push({ path: ["buttons"], message: "quick_replies_not_grouped" });
  const texts = buttons.map((b) => b.text.trim().toLowerCase());
  if (new Set(texts).size !== texts.length) issues.push({ path: ["buttons"], message: "duplicate_button_text" });
  buttons.forEach((b, i) => {
    if (b.type !== "URL") return;
    if (!/^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(b.url.replace(/\{\{\s*1\s*\}\}$/, "x"))) issues.push({ path: ["buttons", i, "url"], message: "invalid_url" });
    const vars = templateVariables(b.url);
    if (vars.length > 1 || (vars.length === 1 && !isDynamicUrl(b.url))) issues.push({ path: ["buttons", i, "url"], message: "url_variable_at_end" });
    if (isDynamicUrl(b.url) && !b.example) issues.push({ path: ["buttons", i, "example"], message: "example_required" });
  });

  if (category === "AUTHENTICATION") issues.push({ path: ["category"], message: "authentication_not_supported" });
  if (category && category !== "AUTHENTICATION" && buttons.some((b) => b.type === "OTP")) issues.push({ path: ["buttons"], message: "otp_only_authentication" });
  if (c.unsupported.length > 0) issues.push({ path: ["unsupported"], message: "unsupported_components" });
  return issues;
}

/* --------------------------------- DTOs ---------------------------------- */

export const WhatsAppTemplate = z.object({
  id: Id,
  channelConnectionId: Id,
  channelName: z.string(),
  wabaId: z.string(),
  metaTemplateId: z.string(),
  name: z.string(),
  language: z.string(),
  category: WaTemplateCategory,
  status: WaTemplateStatus,
  /** Meta's rejection reason (INVALID_FORMAT, PROMOTIONAL, ...) or pause/disable detail. */
  rejectedReason: z.string().nullable(),
  qualityRating: WaTemplateQuality,
  components: WaTemplateComponents,
  /** Number of values needed when sending (header, body, dynamic URL buttons). */
  variables: z.object({ header: z.int(), body: z.int(), buttons: z.array(z.object({ index: z.int(), type: z.string() })) }),
  /** APPROVED and fully supported by our sender. */
  sendable: z.boolean(),
  createdBy: z.object({ id: Id, name: z.string() }).nullable(),
  statusUpdatedAt: IsoDateTime.nullable(),
  lastSyncedAt: IsoDateTime.nullable(),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type WhatsAppTemplate = z.infer<typeof WhatsAppTemplate>;

export const WhatsAppTemplatesResponse = z.object({ items: z.array(WhatsAppTemplate) });
export type WhatsAppTemplatesResponse = z.infer<typeof WhatsAppTemplatesResponse>;

/** GET /whatsapp/templates */
export const WhatsAppTemplateListQuery = z.object({
  channelConnectionId: Id.optional(),
  status: WaTemplateStatus.optional(),
  category: WaTemplateCategory.optional(),
  /** Only templates that can be sent right now (APPROVED + supported). */
  sendable: z.stringbool().optional(),
  q: z.string().trim().max(100).optional(),
});
export type WhatsAppTemplateListQuery = z.infer<typeof WhatsAppTemplateListQuery>;

export const WhatsAppTemplateParams = z.object({ templateId: Id });
export type WhatsAppTemplateParams = z.infer<typeof WhatsAppTemplateParams>;

/** POST /whatsapp/templates — validated here, submitted to Meta, stored as PENDING. */
export const CreateWhatsAppTemplateBody = z
  .object({
    channelConnectionId: Id,
    name: z
      .string()
      .trim()
      .min(1)
      .max(WA_TEMPLATE_LIMITS.nameMax)
      .regex(/^[a-z0-9_]+$/, "name_format"),
    language: WaTemplateLanguage,
    category: WaTemplateCategory,
    /** Let Meta re-categorize (e.g. UTILITY -> MARKETING) instead of rejecting. */
    allowCategoryChange: z.boolean().default(true),
    components: WaTemplateComponents,
  })
  .superRefine((b, ctx) => {
    for (const issue of validateTemplateComponents(b.components, b.category)) {
      ctx.addIssue({ code: "custom", path: issue.path[0] === "category" ? ["category"] : ["components", ...issue.path], message: issue.message });
    }
    if (b.components.header && b.components.header.format !== "TEXT" && !b.components.header.exampleMediaId) {
      ctx.addIssue({ code: "custom", path: ["components", "header", "exampleMediaId"], message: "example_required" });
    }
  });
export type CreateWhatsAppTemplateBody = z.infer<typeof CreateWhatsAppTemplateBody>;

/** POST /whatsapp/templates/sync — one connection, or every WhatsApp connection of the workspace. */
export const SyncWhatsAppTemplatesBody = z.object({ channelConnectionId: Id.optional() });
export type SyncWhatsAppTemplatesBody = z.infer<typeof SyncWhatsAppTemplatesBody>;
export const SyncWhatsAppTemplatesResponse = z.object({
  created: z.int(),
  updated: z.int(),
  removed: z.int(),
  /** Connections that could not be synced (token / permission problems). */
  failed: z.array(z.object({ channelConnectionId: Id, code: z.string(), message: z.string() })),
  items: z.array(WhatsAppTemplate),
});
export type SyncWhatsAppTemplatesResponse = z.infer<typeof SyncWhatsAppTemplatesResponse>;

/* ------------------------------ sending ---------------------------------- */

/** A send-time value: no newlines/tabs, at most 4 consecutive spaces (Meta error 132018). */
export const TemplateParamValue = z
  .string()
  .trim()
  .min(1)
  .max(WA_TEMPLATE_LIMITS.variableValueMax)
  .refine((v) => !/[\n\r\t]/.test(v) && !/ {5,}/.test(v), "param_whitespace");

export const TemplateSendParameters = z.object({
  /** Value for the header `{{1}}`. */
  header: z.array(TemplateParamValue).max(1).default([]),
  /** Values for body `{{1}}..{{n}}`. */
  body: z.array(TemplateParamValue).max(100).default([]),
  /** Dynamic URL suffixes / coupon codes by button index. */
  buttons: z.array(z.object({ index: z.int().min(0).max(9), value: TemplateParamValue })).max(10).default([]),
});
export type TemplateSendParameters = z.infer<typeof TemplateSendParameters>;

/** POST /conversations/:conversationId/template-messages — any member; WhatsApp only; window not required. */
export const SendTemplateMessageBody = z.object({
  clientMessageId: z.uuid(),
  templateId: Id,
  parameters: TemplateSendParameters.default({ header: [], body: [], buttons: [] }),
  /** Header media for IMAGE/VIDEO/DOCUMENT headers (a ready message_attachment). Defaults to the template sample. */
  headerMediaId: Id.nullable().default(null),
});
export type SendTemplateMessageBody = z.infer<typeof SendTemplateMessageBody>;

/* ------------------------------ pure helpers ----------------------------- */

/** Replaces `{{n}}` with values[n-1] (missing values keep the placeholder). */
export function fillTemplateText(text: string, values: readonly string[]): string {
  return text.replace(VARIABLE_RE, (whole, name: string) => {
    const v = /^\d+$/.test(name) ? values[Number(name) - 1] : undefined;
    return v !== undefined && v !== "" ? v : whole;
  });
}

/** Values needed to send a template. */
export function templateVariableCounts(c: WaTemplateComponents): WhatsAppTemplate["variables"] {
  const header = c.header?.format === "TEXT" ? checkTemplateVariables(c.header.text).count : 0;
  const body = checkTemplateVariables(c.body.text).count;
  const buttons = c.buttons.flatMap((b, index) =>
    (b.type === "URL" && isDynamicUrl(b.url)) || b.type === "COPY_CODE" || b.type === "OTP" ? [{ index, type: b.type }] : [],
  );
  return { header, body, buttons };
}

/** Plain-text rendering of a filled template (messages.text, previews). */
export function renderTemplateText(c: WaTemplateComponents, p: Partial<TemplateSendParameters> = {}): string {
  const parts: string[] = [];
  if (c.header?.format === "TEXT") parts.push(fillTemplateText(c.header.text, p.header ?? []));
  parts.push(fillTemplateText(c.body.text, p.body ?? []));
  if (c.footer) parts.push(c.footer.text);
  return parts.join("\n");
}

/** Checks send-time values against the template's variables. Returns field -> error code. */
export function checkTemplateParameters(c: WaTemplateComponents, p: TemplateSendParameters): Record<string, string[]> {
  const counts = templateVariableCounts(c);
  const errors: Record<string, string[]> = {};
  if (p.header.length !== counts.header) errors["parameters.header"] = ["count_mismatch"];
  if (p.body.length !== counts.body) errors["parameters.body"] = ["count_mismatch"];
  const needed = new Set(counts.buttons.map((b) => b.index));
  const given = new Set(p.buttons.map((b) => b.index));
  if (needed.size !== given.size || [...needed].some((i) => !given.has(i))) errors["parameters.buttons"] = ["count_mismatch"];
  if (c.header?.format === "TEXT" && p.header[0] && p.header[0].length > WA_TEMPLATE_LIMITS.headerTextMax) errors["parameters.header"] = ["too_long"];
  if (renderTemplateText({ ...c, header: null, footer: null }, p).length > WA_TEMPLATE_LIMITS.bodyMax) errors["parameters.body"] = ["too_long"];
  return errors;
}
