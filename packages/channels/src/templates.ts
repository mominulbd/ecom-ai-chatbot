/**
 * WhatsApp message templates: conversion between our WaTemplateComponents (@ecom/contracts) and the Graph API.
 * Pure functions (no I/O); the HTTP calls live in adapters/whatsapp.ts.
 *
 *   POST   /{waba-id}/message_templates            create   (toMetaCreateComponents)
 *   GET    /{waba-id}/message_templates            list     (fromMetaTemplate)
 *   DELETE /{waba-id}/message_templates?name&hsm_id delete
 *   POST   /{phone-number-id}/messages type=template send   (toMetaSendComponents)
 */
import {
  WaTemplateCategory,
  WaTemplateStatus,
  isDynamicUrl,
  templateVariables,
  type TemplateSendParameters,
  type WaTemplateButton,
  type WaTemplateComponents,
  type WaTemplateHeader,
} from "@ecom/contracts";

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function arr(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}
function str(v: unknown): string | null {
  if (typeof v === "string") return v;
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return null;
}

/* --------------------------------- create --------------------------------- */

/** Full example URL for a dynamic URL button ("https://shop.com/o/{{1}}" + "1042"). */
export function exampleUrl(url: string, suffix: string | null): string {
  return url.replace(/\{\{\s*1\s*\}\}$/, suffix ?? "");
}

/**
 * Graph `components` for POST /{waba-id}/message_templates. `headerHandle` is the Resumable Upload handle of the
 * sample media (required for IMAGE/VIDEO/DOCUMENT headers).
 */
export function toMetaCreateComponents(c: WaTemplateComponents, headerHandle: string | null = null): Obj[] {
  const out: Obj[] = [];
  if (c.header) {
    if (c.header.format === "TEXT") {
      const h: Obj = { type: "HEADER", format: "TEXT", text: c.header.text };
      if (templateVariables(c.header.text).length > 0 && c.header.example) h["example"] = { header_text: [c.header.example] };
      out.push(h);
    } else {
      out.push({ type: "HEADER", format: c.header.format, ...(headerHandle ? { example: { header_handle: [headerHandle] } } : {}) });
    }
  }
  const body: Obj = { type: "BODY", text: c.body.text };
  if (c.body.examples.length > 0) body["example"] = { body_text: [c.body.examples] };
  out.push(body);
  if (c.footer) out.push({ type: "FOOTER", text: c.footer.text });
  if (c.buttons.length > 0) {
    out.push({
      type: "BUTTONS",
      buttons: c.buttons.map((b): Obj => {
        switch (b.type) {
          case "QUICK_REPLY":
            return { type: "QUICK_REPLY", text: b.text };
          case "URL":
            return { type: "URL", text: b.text, url: b.url, ...(isDynamicUrl(b.url) ? { example: [exampleUrl(b.url, b.example)] } : {}) };
          case "PHONE_NUMBER":
            return { type: "PHONE_NUMBER", text: b.text, phone_number: b.phoneNumber.startsWith("+") ? b.phoneNumber : `+${b.phoneNumber}` };
          case "COPY_CODE":
            return { type: "COPY_CODE", example: b.example ?? "" };
          case "OTP":
            return { type: "OTP", otp_type: b.otpType, text: b.text };
        }
      }),
    });
  }
  return out;
}

/* ---------------------------------- sync ---------------------------------- */

/** Meta template as converted for storage (matches @ecom/db SyncedTemplate). */
export interface ParsedMetaTemplate {
  metaTemplateId: string;
  name: string;
  language: string;
  category: WaTemplateCategory;
  status: WaTemplateStatus;
  rejectedReason: string | null;
  qualityRating: string;
  components: WaTemplateComponents;
}

/** Meta status (incl. webhook-only values) -> our enum. REINSTATED means active again. Unknown -> null. */
export function normalizeTemplateStatus(value: unknown): WaTemplateStatus | null {
  const v = str(value)?.toUpperCase() ?? "";
  if (v === "REINSTATED") return "APPROVED";
  const parsed = WaTemplateStatus.safeParse(v);
  return parsed.success ? parsed.data : null;
}

export function normalizeTemplateCategory(value: unknown): WaTemplateCategory {
  const parsed = WaTemplateCategory.safeParse(str(value)?.toUpperCase());
  return parsed.success ? parsed.data : "UTILITY";
}

/** Meta uses "NONE" for "no rejection reason". */
export function normalizeRejectedReason(value: unknown): string | null {
  const v = str(value);
  return v && v.toUpperCase() !== "NONE" ? v : null;
}

function syncedButton(raw: Obj, unsupported: string[]): WaTemplateButton | null {
  const type = (str(raw["type"]) ?? "").toUpperCase();
  const text = str(raw["text"]) ?? "";
  switch (type) {
    case "QUICK_REPLY":
      return { type: "QUICK_REPLY", text };
    case "URL": {
      const url = str(raw["url"]) ?? "";
      const ex = str(arr(raw["example"])[0]);
      const prefix = url.replace(/\{\{\s*1\s*\}\}$/, "");
      const suffix = isDynamicUrl(url) && ex ? (ex.startsWith(prefix) ? ex.slice(prefix.length) : ex) : null;
      return { type: "URL", text, url, example: suffix };
    }
    case "PHONE_NUMBER":
      return { type: "PHONE_NUMBER", text, phoneNumber: str(raw["phone_number"]) ?? "" };
    case "OTP":
      return { type: "OTP", text: text || "Copy code", otpType: str(raw["otp_type"]) ?? "COPY_CODE" };
    case "COPY_CODE":
      return { type: "COPY_CODE", text: text || "Copy code", example: str(raw["example"]) ?? str(arr(raw["example"])[0]) };
    default:
      unsupported.push(`button:${type.toLowerCase() || "unknown"}`);
      return null;
  }
}

/** Converts one item of GET /{waba-id}/message_templates into our shape. Unknown parts are listed in `unsupported`. */
export function fromMetaTemplate(raw: unknown): ParsedMetaTemplate | null {
  if (!isObj(raw)) return null;
  const id = str(raw["id"]);
  const name = str(raw["name"]);
  const language = str(raw["language"]);
  if (!id || !name || !language) return null;

  const unsupported: string[] = [];
  if ((str(raw["parameter_format"]) ?? "POSITIONAL").toUpperCase() === "NAMED") unsupported.push("named_parameters");
  let header: WaTemplateHeader | null = null;
  let body: WaTemplateComponents["body"] = { text: "", examples: [] };
  let footer: WaTemplateComponents["footer"] = null;
  const buttons: WaTemplateButton[] = [];

  for (const comp of arr(raw["components"])) {
    if (!isObj(comp)) continue;
    const type = (str(comp["type"]) ?? "").toUpperCase();
    const example = isObj(comp["example"]) ? comp["example"] : {};
    if (type === "HEADER") {
      const format = (str(comp["format"]) ?? "TEXT").toUpperCase();
      if (format === "TEXT") header = { format: "TEXT", text: str(comp["text"]) ?? "", example: str(arr(example["header_text"])[0]) };
      else if (format === "IMAGE" || format === "VIDEO" || format === "DOCUMENT") {
        header = { format, exampleMediaId: null, exampleUrl: str(arr(example["header_handle"])[0]) };
      } else unsupported.push(`header:${format.toLowerCase()}`);
    } else if (type === "BODY") {
      const examples = arr(arr(example["body_text"])[0]).map(str).filter((x): x is string => x !== null);
      body = { text: str(comp["text"]) ?? "", examples };
    } else if (type === "FOOTER") {
      const text = str(comp["text"]);
      if (text) footer = { text };
    } else if (type === "BUTTONS") {
      for (const b of arr(comp["buttons"])) {
        if (!isObj(b)) continue;
        const parsed = syncedButton(b, unsupported);
        if (parsed) buttons.push(parsed);
      }
    } else {
      unsupported.push(type.toLowerCase() || "unknown");
    }
  }

  const quality = isObj(raw["quality_score"]) ? str((raw["quality_score"] as Obj)["score"]) : str(raw["quality_score"]);
  return {
    metaTemplateId: id,
    name,
    language,
    category: normalizeTemplateCategory(raw["category"]),
    status: normalizeTemplateStatus(raw["status"]) ?? "PENDING",
    rejectedReason: normalizeRejectedReason(raw["rejected_reason"]),
    qualityRating: (quality ?? "UNKNOWN").toUpperCase(),
    components: { header, body, footer, buttons, unsupported },
  };
}

/* ---------------------------------- send ---------------------------------- */

export interface TemplateSendInput {
  components: WaTemplateComponents;
  parameters: TemplateSendParameters;
  /** Public / signed URL of the header media (IMAGE/VIDEO/DOCUMENT headers). */
  headerMediaUrl?: string | null;
  headerFileName?: string | null;
}

/** `components` for a template send (POST /{phone-number-id}/messages type=template). */
export function toMetaSendComponents(input: TemplateSendInput): Obj[] {
  const { components: c, parameters: p } = input;
  const out: Obj[] = [];
  if (c.header) {
    if (c.header.format === "TEXT") {
      if (p.header.length > 0) out.push({ type: "header", parameters: p.header.map((text) => ({ type: "text", text })) });
    } else {
      if (!input.headerMediaUrl) throw new Error("template header media URL is missing");
      const kind = c.header.format.toLowerCase();
      const media: Obj = { link: input.headerMediaUrl };
      if (kind === "document" && input.headerFileName) media["filename"] = input.headerFileName;
      out.push({ type: "header", parameters: [{ type: kind, [kind]: media }] });
    }
  }
  if (p.body.length > 0) out.push({ type: "body", parameters: p.body.map((text) => ({ type: "text", text })) });
  c.buttons.forEach((b, index) => {
    const value = p.buttons.find((x) => x.index === index)?.value;
    if (b.type === "URL" && isDynamicUrl(b.url)) {
      out.push({ type: "button", sub_type: "url", index: String(index), parameters: [{ type: "text", text: value ?? "" }] });
    } else if (b.type === "COPY_CODE") {
      out.push({ type: "button", sub_type: "copy_code", index: String(index), parameters: [{ type: "coupon_code", coupon_code: value ?? "" }] });
    } else if (b.type === "OTP") {
      // Authentication templates: the code goes into the body and the copy-code / one-tap button.
      out.push({ type: "button", sub_type: "url", index: String(index), parameters: [{ type: "text", text: value ?? p.body[0] ?? "" }] });
    }
  });
  return out;
}
