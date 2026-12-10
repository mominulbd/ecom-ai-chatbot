import { describe, expect, it } from "vitest";
import { NormalizedEvent } from "./events.js";
import { parseMetaWebhook, providerForObject } from "./webhook.js";

const APP_ID = "111";

describe("parseMetaWebhook", () => {
  it("returns null for unknown objects", () => {
    expect(parseMetaWebhook({ object: "user", entry: [] })).toBeNull();
    expect(providerForObject("page")).toBe("meta_page");
  });

  it("parses Messenger text, echo, quick reply, postback, read and delivery", () => {
    const body = {
      object: "page",
      entry: [
        {
          id: "PAGE1",
          time: 1765000000000,
          messaging: [
            { sender: { id: "U1" }, recipient: { id: "PAGE1" }, timestamp: 1765000000000, message: { mid: "m1", text: "দাম কত?" } },
            { sender: { id: "PAGE1" }, recipient: { id: "U1" }, timestamp: 1765000001000, message: { mid: "m2", text: "৳৫০০", is_echo: true, app_id: 111 } },
            { sender: { id: "PAGE1" }, recipient: { id: "U1" }, timestamp: 1765000001500, message: { mid: "m2b", text: "hi", is_echo: true } },
            { sender: { id: "U1" }, recipient: { id: "PAGE1" }, timestamp: 1765000002000, message: { mid: "m3", text: "Order", quick_reply: { payload: "ORDER" } } },
            { sender: { id: "U1" }, recipient: { id: "PAGE1" }, timestamp: 1765000003000, postback: { mid: "m4", title: "Start", payload: "GET_STARTED" } },
            { sender: { id: "U1" }, recipient: { id: "PAGE1" }, timestamp: 1765000004000, read: { watermark: 1765000003000 } },
            { sender: { id: "U1" }, recipient: { id: "PAGE1" }, timestamp: 1765000005000, delivery: { mids: ["m2"], watermark: 1765000003000 } },
            {
              sender: { id: "U1" },
              recipient: { id: "PAGE1" },
              timestamp: 1765000006000,
              message: { mid: "m5", attachments: [{ type: "image", payload: { url: "https://cdn.example/x.jpg" } }] },
            },
          ],
        },
      ],
    };
    const parsed = parseMetaWebhook(body, { appId: APP_ID });
    expect(parsed?.provider).toBe("meta_page");
    const events = parsed?.events ?? [];
    for (const e of events) expect(NormalizedEvent.safeParse(e).success).toBe(true);
    expect(events).toHaveLength(8);
    const [text, echo, inboxEcho, qr, pb, read, delivery, image] = events;
    expect(text).toMatchObject({ kind: "message", channel: "messenger", direction: "inbound", externalUserId: "U1", content: { type: "text", text: "দাম কত?" } });
    expect(echo).toMatchObject({ kind: "message", direction: "outbound", externalUserId: "U1", origin: "app" });
    expect(inboxEcho).toMatchObject({ origin: "page_inbox" });
    expect(qr).toMatchObject({ content: { type: "postback", payload: "ORDER" } });
    expect(pb).toMatchObject({ content: { type: "postback", payload: "GET_STARTED", title: "Start" } });
    expect(read).toMatchObject({ kind: "status", status: "read", externalMessageIds: [] });
    expect(delivery).toMatchObject({ kind: "status", status: "delivered", externalMessageIds: ["m2"] });
    expect(image).toMatchObject({ content: { type: "media" }, media: [{ kind: "image", url: "https://cdn.example/x.jpg" }] });
  });

  it("parses Page feed comments and ignores reactions", () => {
    const body = {
      object: "page",
      entry: [
        {
          id: "PAGE1",
          time: 1765000000,
          changes: [
            {
              field: "feed",
              value: {
                item: "comment",
                verb: "add",
                comment_id: "POST1_C1",
                post_id: "PAGE1_POST1",
                parent_id: "PAGE1_POST1",
                from: { id: "U9", name: "Rahim" },
                message: "price?",
                created_time: 1765000000,
              },
            },
            { field: "feed", value: { item: "reaction", verb: "add", post_id: "PAGE1_POST1" } },
          ],
        },
      ],
    };
    const parsed = parseMetaWebhook(body);
    expect(parsed?.events).toHaveLength(1);
    expect(parsed?.events[0]).toMatchObject({ kind: "comment", channel: "fb_comments", parentCommentId: null, authorName: "Rahim", isOwn: false });
    expect(parsed?.ignored["feed_reaction"]).toBe(1);
  });

  it("parses Instagram DMs and comments", () => {
    const body = {
      object: "instagram",
      entry: [
        {
          id: "IG1",
          time: 1765000000,
          messaging: [{ sender: { id: "S1" }, recipient: { id: "IG1" }, timestamp: 1765000000000, message: { mid: "ig1", text: "hello" } }],
          changes: [{ field: "comments", value: { id: "C1", text: "dm me", from: { id: "S2", username: "rina" }, media: { id: "M1", media_product_type: "REELS" } } }],
        },
      ],
    };
    const events = parseMetaWebhook(body)?.events ?? [];
    expect(events.map((e) => e.kind)).toEqual(["message", "comment"]);
    expect(events[1]).toMatchObject({ channel: "instagram", authorName: "rina", postId: "M1", mediaProductType: "REELS" });
  });

  it("parses WhatsApp messages, statuses, echoes and history", () => {
    const meta = { display_phone_number: "8801700000000", phone_number_id: "PN1" };
    const body = {
      object: "whatsapp_business_account",
      entry: [
        {
          id: "WABA1",
          changes: [
            {
              field: "messages",
              value: {
                messaging_product: "whatsapp",
                metadata: meta,
                contacts: [{ wa_id: "8801711111111", profile: { name: "Karim" } }],
                messages: [
                  { from: "8801711111111", id: "wamid.1", timestamp: "1765000000", type: "text", text: { body: "assalamu alaikum" } },
                  { from: "8801711111111", id: "wamid.2", timestamp: "1765000001", type: "audio", audio: { id: "MEDIA1", mime_type: "audio/ogg", voice: true } },
                  { from: "8801711111111", id: "wamid.3", timestamp: "1765000002", type: "interactive", interactive: { type: "button_reply", button_reply: { id: "YES", title: "হ্যাঁ" } } },
                  { from: "8801711111111", id: "wamid.4", timestamp: "1765000003", type: "reaction", reaction: { message_id: "wamid.0", emoji: "👍" } },
                ],
                statuses: [{ id: "wamid.9", status: "read", timestamp: "1765000004", recipient_id: "8801711111111" }],
              },
            },
            { field: "smb_message_echoes", value: { metadata: meta, message_echoes: [{ from: "8801700000000", to: "8801722222222", id: "wamid.e", timestamp: "1765000005", type: "text", text: { body: "ok" } }] } },
            {
              field: "history",
              value: {
                metadata: meta,
                history: [{ threads: [{ id: "8801733333333", messages: [{ from: "8801733333333", id: "wamid.h", timestamp: "1700000000", type: "text", text: { body: "old" } }] }] }],
              },
            },
          ],
        },
      ],
    };
    const events = parseMetaWebhook(body)?.events ?? [];
    for (const e of events) expect(NormalizedEvent.safeParse(e).success).toBe(true);
    expect(events.map((e) => e.kind)).toEqual(["message", "message", "message", "reaction", "status", "message", "message"]);
    expect(events[0]).toMatchObject({ accountId: "PN1", parentAccountId: "WABA1", profileName: "Karim" });
    expect(events[1]).toMatchObject({ media: [{ providerMediaId: "MEDIA1", voice: true }] });
    expect(events[2]).toMatchObject({ content: { type: "postback", payload: "YES" } });
    expect(events[5]).toMatchObject({ direction: "outbound", origin: "wa_business_app", externalUserId: "8801722222222" });
    expect(events[6]).toMatchObject({ historical: true, direction: "inbound" });
  });
});
