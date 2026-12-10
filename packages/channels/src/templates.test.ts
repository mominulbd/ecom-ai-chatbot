import { describe, expect, it } from "vitest";
import {
  CreateWhatsAppTemplateBody,
  WaTemplateComponents,
  checkTemplateParameters,
  renderTemplateText,
  templateVariableCounts,
  type WaTemplateComponents as Components,
} from "@ecom/contracts";
import { WhatsAppAdapter } from "./adapters/whatsapp.js";
import { NormalizedEvent } from "./events.js";
import { GraphClient } from "./graph.js";
import { fromMetaTemplate, toMetaCreateComponents, toMetaSendComponents } from "./templates.js";
import { parseMetaWebhook } from "./webhook.js";

const components: Components = WaTemplateComponents.parse({
  header: { format: "TEXT", text: "অর্ডার {{1}}", example: "#1042" },
  body: { text: "প্রিয় {{1}}, আপনার অর্ডার {{2}} পাঠানো হয়েছে। ধন্যবাদ!", examples: ["রহিম", "#1042"] },
  footer: { text: "Demo Shop" },
  buttons: [
    { type: "URL", text: "Track", url: "https://shop.example/o/{{1}}", example: "1042" },
    { type: "PHONE_NUMBER", text: "Call us", phoneNumber: "+8801712345678" },
    { type: "QUICK_REPLY", text: "ধন্যবাদ" },
  ],
});

function fakeFetch(responses: Array<{ status?: number; body: unknown }>) {
  const calls: Array<{ url: string; method: string; body: unknown; headers: Record<string, string> }> = [];
  const impl = (async (input: string | URL | Request, init?: RequestInit) => {
    const raw = init?.body;
    calls.push({
      url: String(input),
      method: init?.method ?? "GET",
      body: typeof raw === "string" ? JSON.parse(raw) : raw,
      headers: (init?.headers ?? {}) as Record<string, string>,
    });
    const next = responses.shift() ?? { body: {} };
    return new Response(JSON.stringify(next.body), { status: next.status ?? 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  return { calls, impl };
}

function adapter(f: typeof fetch) {
  return new WhatsAppAdapter(
    new GraphClient({ appId: "APP", appSecret: "secret", graphVersion: "v24.0", instagramAppId: "", instagramAppSecret: "", fetch: f }),
  );
}
const cred = { accessToken: "TOKEN", externalId: "PHONE1", externalParentId: "WABA1" };

describe("template validation (contracts)", () => {
  const base = { channelConnectionId: "0193a3d2-6c1e-7a1b-8c2d-3e4f5a6b7c8d", name: "order_shipped", language: "bn", category: "UTILITY" };

  it("accepts a valid template", () => {
    expect(CreateWhatsAppTemplateBody.safeParse({ ...base, components }).success).toBe(true);
  });

  it("rejects non-sequential variables, missing examples, edge variables and bad names", () => {
    const bad = (body: Partial<Components["body"]>, extra: Record<string, unknown> = {}) =>
      CreateWhatsAppTemplateBody.safeParse({ ...base, ...extra, components: { body: { text: "hello there friend", examples: [], ...body } } });
    const messages = (r: ReturnType<typeof bad>) => (r.success ? [] : r.error.issues.map((i) => i.message));
    expect(messages(bad({ text: "Hi there {{1}} and {{3}} ok", examples: ["a", "b"] }))).toContain("variables_not_sequential");
    expect(messages(bad({ text: "Hi there {{1}} welcome back", examples: [] }))).toContain("examples_count_mismatch");
    expect(messages(bad({ text: "{{1}} is your order today", examples: ["a"] }))).toContain("variable_at_edge");
    expect(messages(bad({ text: "Hi {{name}} welcome", examples: ["a"] }))).toContain("variables_must_be_numbers");
    expect(messages(bad({}, { name: "Order Shipped" }))).toContain("name_format");
    expect(messages(bad({}, { category: "AUTHENTICATION" }))).toContain("authentication_not_supported");
  });

  it("enforces button limits and grouping", () => {
    const r = CreateWhatsAppTemplateBody.safeParse({
      ...base,
      components: {
        body: { text: "hello there friend", examples: [] },
        buttons: [
          { type: "QUICK_REPLY", text: "A" },
          { type: "URL", text: "Site", url: "https://a.example" },
          { type: "QUICK_REPLY", text: "B" },
          { type: "PHONE_NUMBER", text: "Call", phoneNumber: "+8801712345678" },
          { type: "PHONE_NUMBER", text: "Call 2", phoneNumber: "+8801712345679" },
        ],
      },
    });
    expect(r.success).toBe(false);
    const msgs = r.success ? [] : r.error.issues.map((i) => i.message);
    expect(msgs).toContain("quick_replies_not_grouped");
    expect(msgs).toContain("too_many_phone_buttons");
  });

  it("counts, checks and renders send-time parameters", () => {
    expect(templateVariableCounts(components)).toEqual({ header: 1, body: 2, buttons: [{ index: 0, type: "URL" }] });
    const p = { header: ["#7"], body: ["করিম", "#7"], buttons: [{ index: 0, value: "7" }] };
    expect(checkTemplateParameters(components, p)).toEqual({});
    expect(checkTemplateParameters(components, { ...p, body: ["x"] })).toHaveProperty("parameters.body");
    expect(renderTemplateText(components, p)).toBe("অর্ডার #7\nপ্রিয় করিম, আপনার অর্ডার #7 পাঠানো হয়েছে। ধন্যবাদ!\nDemo Shop");
  });
});

describe("Graph conversion", () => {
  it("builds create components with examples", () => {
    const out = toMetaCreateComponents(components);
    expect(out).toEqual([
      { type: "HEADER", format: "TEXT", text: "অর্ডার {{1}}", example: { header_text: ["#1042"] } },
      { type: "BODY", text: components.body.text, example: { body_text: [["রহিম", "#1042"]] } },
      { type: "FOOTER", text: "Demo Shop" },
      {
        type: "BUTTONS",
        buttons: [
          { type: "URL", text: "Track", url: "https://shop.example/o/{{1}}", example: ["https://shop.example/o/1042"] },
          { type: "PHONE_NUMBER", text: "Call us", phone_number: "+8801712345678" },
          { type: "QUICK_REPLY", text: "ধন্যবাদ" },
        ],
      },
    ]);
    const media = toMetaCreateComponents({ ...components, header: { format: "IMAGE", exampleMediaId: null, exampleUrl: null } }, "4::handle");
    expect(media[0]).toEqual({ type: "HEADER", format: "IMAGE", example: { header_handle: ["4::handle"] } });
  });

  it("round-trips a listed template and flags unsupported parts", () => {
    const parsed = fromMetaTemplate({
      id: "991",
      name: "order_shipped",
      language: "bn",
      status: "APPROVED",
      category: "UTILITY",
      rejected_reason: "NONE",
      quality_score: { score: "GREEN" },
      components: [...toMetaCreateComponents(components), { type: "CAROUSEL", cards: [] }],
    });
    expect(parsed).toMatchObject({ metaTemplateId: "991", status: "APPROVED", rejectedReason: null, qualityRating: "GREEN" });
    expect(parsed?.components.buttons[0]).toEqual({ type: "URL", text: "Track", url: "https://shop.example/o/{{1}}", example: "1042" });
    expect(parsed?.components.body.examples).toEqual(["রহিম", "#1042"]);
    expect(parsed?.components.unsupported).toEqual(["carousel"]);
    expect(fromMetaTemplate({ id: "1", name: "x", language: "en", status: "REJECTED", rejected_reason: "INVALID_FORMAT", components: [] })?.rejectedReason).toBe(
      "INVALID_FORMAT",
    );
    expect(fromMetaTemplate({ name: "x" })).toBeNull();
  });

  it("builds send components (text header, body, dynamic url) and media headers", () => {
    const p = { header: ["#7"], body: ["করিম", "#7"], buttons: [{ index: 0, value: "7" }] };
    expect(toMetaSendComponents({ components, parameters: p })).toEqual([
      { type: "header", parameters: [{ type: "text", text: "#7" }] },
      { type: "body", parameters: [{ type: "text", text: "করিম" }, { type: "text", text: "#7" }] },
      { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: "7" }] },
    ]);
    const img = { ...components, header: { format: "IMAGE" as const, exampleMediaId: null, exampleUrl: null } };
    expect(() => toMetaSendComponents({ components: img, parameters: { ...p, header: [] } })).toThrow();
    expect(toMetaSendComponents({ components: img, parameters: { ...p, header: [] }, headerMediaUrl: "https://cdn.example/a.jpg" })[0]).toEqual({
      type: "header",
      parameters: [{ type: "image", image: { link: "https://cdn.example/a.jpg" } }],
    });
  });
});

describe("WhatsAppAdapter templates", () => {
  it("creates, lists (paged), deletes and sends", async () => {
    const { calls, impl } = fakeFetch([
      { body: { id: "991", status: "PENDING", category: "UTILITY" } },
      {
        body: {
          data: [{ id: "991", name: "order_shipped", language: "bn", status: "PENDING", category: "UTILITY", components: toMetaCreateComponents(components) }],
          paging: { cursors: { after: "CUR1" }, next: "https://graph.facebook.com/next" },
        },
      },
      { body: { data: [{ id: "992", name: "promo", language: "en", status: "APPROVED", category: "MARKETING", components: [{ type: "BODY", text: "Hi" }] }], paging: {} } },
      { body: { success: true } },
      { body: { messaging_product: "whatsapp", contacts: [{ wa_id: "8801712345678" }], messages: [{ id: "wamid.T1" }] } },
    ]);
    const wa = adapter(impl);

    const created = await wa.createTemplate(cred, { name: "order_shipped", language: "bn", category: "UTILITY", allowCategoryChange: true, components });
    expect(created).toEqual({ id: "991", status: "PENDING", category: "UTILITY" });
    expect(calls[0]?.url).toContain("/v24.0/WABA1/message_templates");
    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.body).toMatchObject({ name: "order_shipped", language: "bn", category: "UTILITY", allow_category_change: true });

    const all = await wa.listAllTemplates(cred);
    expect(all.map((t) => t.metaTemplateId)).toEqual(["991", "992"]);
    expect(new URL(calls[2]!.url).searchParams.get("after")).toBe("CUR1");

    await wa.deleteTemplate(cred, { name: "order_shipped", metaTemplateId: "991" });
    const del = new URL(calls[3]!.url);
    expect(calls[3]?.method).toBe("DELETE");
    expect(del.searchParams.get("name")).toBe("order_shipped");
    expect(del.searchParams.get("hsm_id")).toBe("991");

    const sent = await wa.sendContent(cred, { id: "8801712345678" }, {
      type: "template",
      name: "order_shipped",
      language: "bn",
      text: "x",
      components,
      parameters: { header: ["#7"], body: ["করিম", "#7"], buttons: [{ index: 0, value: "7" }] },
    });
    expect(sent.externalMessageIds).toEqual(["wamid.T1"]);
    expect(calls[4]?.url).toContain("/PHONE1/messages");
    expect(calls[4]?.body).toMatchObject({
      type: "template",
      to: "8801712345678",
      template: { name: "order_shipped", language: { code: "bn" }, components: [{ type: "header" }, { type: "body" }, { type: "button" }] },
    });
  });

  it("maps Meta errors on create (no credentials / bad token)", async () => {
    const { impl } = fakeFetch([{ status: 400, body: { error: { message: "Invalid OAuth access token", code: 190 } } }]);
    await expect(adapter(impl).createTemplate(cred, { name: "x", language: "bn", category: "UTILITY", allowCategoryChange: true, components })).rejects.toMatchObject({
      name: "MetaApiError",
      kind: "token_invalid",
    });
    await expect(adapter(impl).listTemplates({ ...cred, externalParentId: null })).rejects.toMatchObject({ kind: "invalid_request" });
  });
});

describe("template webhooks", () => {
  it("parses status, quality and category updates", () => {
    const body = {
      object: "whatsapp_business_account",
      entry: [
        {
          id: "WABA1",
          time: 1765000000,
          changes: [
            {
              field: "message_template_status_update",
              value: { event: "REJECTED", message_template_id: 991, message_template_name: "order_shipped", message_template_language: "bn", reason: "INVALID_FORMAT" },
            },
            {
              field: "message_template_status_update",
              value: { event: "REINSTATED", message_template_id: 992, message_template_name: "promo", message_template_language: "en", reason: "NONE" },
            },
            {
              field: "message_template_quality_update",
              value: { previous_quality_score: "GREEN", new_quality_score: "YELLOW", message_template_id: 992, message_template_name: "promo", message_template_language: "en" },
            },
            {
              field: "template_category_update",
              value: { message_template_id: 993, message_template_name: "x", message_template_language: "en", previous_category: "UTILITY", new_category: "MARKETING" },
            },
          ],
        },
      ],
    };
    const events = parseMetaWebhook(body)?.events ?? [];
    for (const e of events) expect(NormalizedEvent.safeParse(e).success).toBe(true);
    expect(events).toHaveLength(4);
    expect(events[0]).toMatchObject({ kind: "template", update: "status", accountId: "WABA1", metaTemplateId: "991", status: "REJECTED", reason: "INVALID_FORMAT" });
    expect(events[1]).toMatchObject({ status: "APPROVED", rawStatus: "REINSTATED", reason: null });
    expect(events[2]).toMatchObject({ update: "quality", qualityRating: "YELLOW", previousQualityRating: "GREEN", status: null });
    expect(events[3]).toMatchObject({ update: "category", category: "MARKETING", previousCategory: "UTILITY" });
    expect(events[0]?.occurredAt).toBe(new Date(1765000000 * 1000).toISOString());
  });
});
