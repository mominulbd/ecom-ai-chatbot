import { describe, expect, it } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import { ConversationListQuery } from "@ecom/contracts";
import { and } from "@ecom/db";
import { conversationWhere, normalizeConversationFilters } from "./conversation-filters.js";
import { decodeCursor, encodeCursor } from "./cursor.js";
import { escapeLike, searchPatterns } from "./search.js";

const ME = "0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b";
const OTHER = "0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5c";
const WS = "0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5d";
const TAG = "0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5e";

/** Parses a raw query string the way the controller does. */
const q = (raw: Record<string, string>) => ConversationListQuery.parse(raw);
const dialect = new PgDialect();
const render = (spec: ReturnType<typeof normalizeConversationFilters>) => dialect.sqlToQuery(and(...conversationWhere(WS, spec))!);

describe("normalizeConversationFilters", () => {
  it("defaults to all conversations", () => {
    expect(normalizeConversationFilters(q({}), ME)).toEqual({ impossible: false });
  });

  it("maps the quick filters", () => {
    expect(normalizeConversationFilters(q({ filter: "mine" }), ME).assignee).toEqual({ kind: "user", userId: ME });
    expect(normalizeConversationFilters(q({ filter: "unassigned" }), ME).assignee).toEqual({ kind: "none" });
    expect(normalizeConversationFilters(q({ filter: "ai" }), ME).aiMode).toBe("ai");
    expect(normalizeConversationFilters(q({ filter: "human" }), ME).aiMode).toBe("human");
    expect(normalizeConversationFilters(q({ filter: "waiting" }), ME)).toMatchObject({ aiMode: "human", waitingOnHuman: true });
  });

  it("passes through explicit filters", () => {
    const spec = normalizeConversationFilters(
      q({ status: "open", channel: "whatsapp", assigneeId: OTHER, aiMode: "ai", tagId: TAG, unread: "true" }),
      ME,
    );
    expect(spec).toMatchObject({
      status: "open",
      channel: "whatsapp",
      assignee: { kind: "user", userId: OTHER },
      aiMode: "ai",
      tagId: TAG,
      unread: true,
      impossible: false,
    });
  });

  it("parses unread=false", () => {
    expect(normalizeConversationFilters(q({ unread: "false" }), ME).unread).toBe(false);
  });

  it("flags contradictory combinations as impossible", () => {
    expect(normalizeConversationFilters(q({ filter: "mine", assigneeId: OTHER }), ME).impossible).toBe(true);
    expect(normalizeConversationFilters(q({ filter: "unassigned", assigneeId: OTHER }), ME).impossible).toBe(true);
    expect(normalizeConversationFilters(q({ filter: "ai", aiMode: "human" }), ME).impossible).toBe(true);
    expect(normalizeConversationFilters(q({ filter: "waiting", aiMode: "ai" }), ME).impossible).toBe(true);
  });

  it("accepts compatible duplicates", () => {
    expect(normalizeConversationFilters(q({ filter: "mine", assigneeId: ME }), ME).impossible).toBe(false);
    expect(normalizeConversationFilters(q({ filter: "human", aiMode: "human" }), ME).impossible).toBe(false);
  });

  it("builds search patterns (text + phone)", () => {
    expect(normalizeConversationFilters(q({ q: "  Rahim " }), ME).search).toEqual({ text: "%Rahim%", phone: null });
    expect(normalizeConversationFilters(q({ q: "০১৭১১" }), ME).search).toEqual({ text: "%০১৭১১%", phone: "%01711%" });
  });
});

describe("conversationWhere (SQL)", () => {
  it("is always scoped to the workspace", () => {
    const { sql, params } = render(normalizeConversationFilters(q({}), ME));
    expect(sql).toContain('"conversations"."workspace_id" = $1');
    expect(params).toEqual([WS]);
  });

  it("renders every filter with bound parameters", () => {
    const { sql, params } = render(
      normalizeConversationFilters(q({ status: "pending", channel: "messenger", filter: "waiting", tagId: TAG, unread: "true", q: "50%" }), ME),
    );
    expect(sql).toContain('"conversations"."status" = $');
    expect(sql).toContain('"conversations"."channel" = $');
    expect(sql).toContain('"conversations"."ai_mode" = $');
    expect(sql).toContain('"conversations"."last_message_direction" = $');
    expect(sql).toContain('"conversations"."unread_count" > $');
    expect(sql).toContain("exists (select 1 from \"conversation_tags\"");
    expect(sql).toContain('"contacts"."display_name" ilike $');
    expect(params).toEqual(expect.arrayContaining([WS, "pending", "messenger", "human", "inbound", 0, TAG, "%50\\%%"]));
    // No user input is interpolated into the SQL text.
    expect(sql).not.toContain("50%");
  });

  it("renders unassigned as IS NULL and mine as equality", () => {
    expect(render(normalizeConversationFilters(q({ filter: "unassigned" }), ME)).sql).toContain('"conversations"."assignee_user_id" is null');
    const mine = render(normalizeConversationFilters(q({ filter: "mine" }), ME));
    expect(mine.sql).toContain('"conversations"."assignee_user_id" = $');
    expect(mine.params).toContain(ME);
  });

  it("short-circuits impossible filters", () => {
    expect(render(normalizeConversationFilters(q({ filter: "ai", aiMode: "human" }), ME)).sql).toContain("false");
  });

  it("adds the phone pattern only for numeric searches", () => {
    expect(render(normalizeConversationFilters(q({ q: "+880 1711-000" }), ME)).sql).toContain('"contacts"."phone" ilike $');
    expect(render(normalizeConversationFilters(q({ q: "Karim" }), ME)).sql).not.toContain('"contacts"."phone"');
  });
});

describe("search helpers", () => {
  it("escapes LIKE wildcards", () => {
    expect(escapeLike("100%_\\")).toBe("100\\%\\_\\\\");
  });

  it("normalizes +880 numbers to the stored 01… form", () => {
    expect(searchPatterns("+8801711000000")?.phone).toBe("%01711000000%");
    expect(searchPatterns("   ")).toBeNull();
  });
});

describe("cursor", () => {
  it("round-trips the Postgres timestamp text and id", () => {
    const pos = { t: "2026-12-10 09:15:02.123456+00", id: ME };
    expect(decodeCursor(encodeCursor(pos))).toEqual(pos);
    expect(decodeCursor(undefined)).toBeNull();
  });

  it("rejects tampered cursors with VALIDATION_FAILED", () => {
    expect(() => decodeCursor("garbage")).toThrowError(/Invalid cursor/);
    const bad = Buffer.from(JSON.stringify(["'; drop table x; --", ME])).toString("base64url");
    expect(() => decodeCursor(bad)).toThrowError(/Invalid cursor/);
  });
});
