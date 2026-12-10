import { describe, expect, it } from "vitest";
import { MediaRehostJob } from "@ecom/contracts";
import { MetaApiError, parseMetaWebhook } from "@ecom/channels";
import { mapEvent, toSendError, waMediaUrl } from "./channels.binding.js";

const APP_ID = "111";

function parse(body: unknown) {
  return (parseMetaWebhook(body, { appId: APP_ID })?.events ?? []).map(mapEvent);
}

describe("mapEvent (Messenger)", () => {
  const events = parse({
    object: "page",
    entry: [
      {
        id: "PAGE1",
        time: 1765000000000,
        messaging: [
          { sender: { id: "U1" }, recipient: { id: "PAGE1" }, timestamp: 1765000000000, message: { mid: "m1", text: "দাম কত?" } },
          { sender: { id: "PAGE1" }, recipient: { id: "U1" }, timestamp: 1765000001000, message: { mid: "m2", text: "৳৫০০", is_echo: true, app_id: 111 } },
          { sender: { id: "PAGE1" }, recipient: { id: "U1" }, timestamp: 1765000001500, message: { mid: "m2b", text: "hi", is_echo: true } },
          {
            sender: { id: "U1" },
            recipient: { id: "PAGE1" },
            timestamp: 1765000002000,
            message: { mid: "m3", text: "✅ কনফার্ম", quick_reply: { payload: "ORDER_CONFIRM:0193b8a0-0000-7000-8000-000000000001" } },
          },
          { sender: { id: "U1" }, recipient: { id: "PAGE1" }, timestamp: 1765000005000, delivery: { mids: ["m2"], watermark: 1765000003000 } },
          { sender: { id: "U1" }, recipient: { id: "PAGE1" }, timestamp: 1765000006000, message: { mid: "m5", attachments: [{ type: "image", payload: { url: "https://cdn.example/x.jpg" } }] } },
        ],
      },
    ],
  });

  it("maps customer messages", () => {
    expect(events[0]).toMatchObject({
      kind: "message",
      channel: "messenger",
      accountExternalId: "PAGE1",
      customerExternalId: "U1",
      externalMessageId: "m1",
      isEcho: false,
      echoIsOwn: false,
      suppressAutomation: false,
      text: "দাম কত?",
    });
  });

  it("tells our own echoes from Page Inbox echoes", () => {
    expect(events[1]).toMatchObject({ isEcho: true, echoIsOwn: true, customerExternalId: "U1" });
    expect(events[2]).toMatchObject({ isEcho: true, echoIsOwn: false, echoOrigin: "page_inbox" });
  });

  it("exposes quick-reply payloads as postbacks", () => {
    expect(events[3]).toMatchObject({ kind: "message", postbackPayload: "ORDER_CONFIRM:0193b8a0-0000-7000-8000-000000000001" });
  });

  it("maps delivery statuses with message ids", () => {
    expect(events[4]).toMatchObject({ kind: "status", status: "delivered", externalMessageIds: ["m2"], customerExternalId: "U1" });
  });

  it("maps attachments to rehostable sources", () => {
    expect(events[5]).toMatchObject({ kind: "message", attachments: [{ kind: "image", sourceUrl: "https://cdn.example/x.jpg" }] });
  });
});

describe("WhatsApp media ids", () => {
  it("encode as a URL that passes the media.rehost job schema", () => {
    const job = MediaRehostJob.safeParse({
      workspaceId: "0193b8a0-0000-7000-8000-000000000001",
      mediaAssetId: "0193b8a0-0000-7000-8000-000000000002",
      sourceUrl: waMediaUrl("1234567890"),
    });
    expect(job.success).toBe(true);
  });
});

describe("toSendError", () => {
  it("maps Meta error kinds to retry semantics", () => {
    expect(toSendError(new MetaApiError({ kind: "rate_limited", message: "x", retryAfterMs: 5_000 }))).toMatchObject({ kind: "throttled", retryable: true, retryAfterMs: 5_000 });
    expect(toSendError(new MetaApiError({ kind: "temporary", message: "x" })).retryable).toBe(true);
    expect(toSendError(new MetaApiError({ kind: "timeout", message: "x" }))).toMatchObject({ kind: "ambiguous", retryable: false });
    expect(toSendError(new MetaApiError({ kind: "token_invalid", message: "x" }))).toMatchObject({ kind: "auth", retryable: false });
    expect(toSendError(new MetaApiError({ kind: "window_closed", message: "x" }))).toMatchObject({ kind: "policy", retryable: false });
  });
});

describe("mapEvent (WhatsApp templates)", () => {
  it("maps template status updates to port events keyed by the WABA", () => {
    const [e] = parse({
      object: "whatsapp_business_account",
      entry: [
        {
          id: "WABA1",
          time: 1765000000,
          changes: [
            {
              field: "message_template_status_update",
              value: { event: "APPROVED", message_template_id: 991, message_template_name: "order_shipped", message_template_language: "bn", reason: "NONE" },
            },
          ],
        },
      ],
    });
    expect(e).toMatchObject({ kind: "template", accountExternalId: "WABA1", metaTemplateId: "991", update: "status", status: "APPROVED", reason: null });
  });
});
