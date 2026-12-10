import { describe, expect, it, vi } from "vitest";
import { pino } from "pino";
import { hmacSha256 } from "@ecom/shared/crypto";
import { buildApp, type InboundQueue, type WebhookStore } from "./app.js";

const SECRET = "test-secret";

function setup(storeImpl?: Partial<WebhookStore>) {
  const rows = new Map<string, { id: string; status: string }>();
  let n = 0;
  const store: WebhookStore = {
    insert: vi.fn(async (row) => {
      const existing = rows.get(row.dedupeKey);
      if (existing) return { ...existing, inserted: false };
      const id = `00000000-0000-7000-8000-00000000000${++n}`;
      rows.set(row.dedupeKey, { id, status: "received" });
      return { id, inserted: true, status: "received" };
    }),
    ping: async () => 1,
    ...storeImpl,
  };
  const queue: InboundQueue = { enqueue: vi.fn(async () => undefined), ping: async () => 1 };
  const app = buildApp({
    config: { verifyToken: "vt", appSecrets: [SECRET, undefined], bodyLimit: 1024 * 1024, version: "test" },
    log: pino({ level: "silent" }),
    store,
    queue,
  });
  return { app, store, queue, rows };
}

const body = JSON.stringify({ object: "page", entry: [{ id: "P1", messaging: [{ sender: { id: "U" }, message: { mid: "m", text: "হাই é" } }] }] });
const sign = (raw: string, secret = SECRET) => `sha256=${hmacSha256(secret, raw)}`;

describe("ingest", () => {
  it("answers the verification handshake", async () => {
    const { app } = setup();
    const ok = await app.inject({ method: "GET", url: "/webhooks/meta?hub.mode=subscribe&hub.verify_token=vt&hub.challenge=123" });
    expect(ok.statusCode).toBe(200);
    expect(ok.body).toBe("123");
    const bad = await app.inject({ method: "GET", url: "/webhooks/meta?hub.mode=subscribe&hub.verify_token=nope&hub.challenge=123" });
    expect(bad.statusCode).toBe(403);
  });

  it("rejects bad signatures", async () => {
    const { app, store } = setup();
    const res = await app.inject({ method: "POST", url: "/webhooks/meta", payload: body, headers: { "content-type": "application/json", "x-hub-signature-256": sign(body, "wrong") } });
    expect(res.statusCode).toBe(401);
    expect(store.insert).not.toHaveBeenCalled();
  });

  it("stores, enqueues and dedupes valid webhooks", async () => {
    const { app, queue } = setup();
    const headers = { "content-type": "application/json", "x-hub-signature-256": sign(body) };
    const first = await app.inject({ method: "POST", url: "/webhooks/meta", payload: body, headers });
    expect(first.statusCode).toBe(200);
    expect(queue.enqueue).toHaveBeenCalledTimes(1);
    const second = await app.inject({ method: "POST", url: "/webhooks/meta", payload: body, headers });
    expect(second.statusCode).toBe(200);
    // still "received" -> re-enqueued with the same jobId (idempotent in BullMQ)
    expect(queue.enqueue).toHaveBeenCalledTimes(2);
  });

  it("returns 500 when the store fails so Meta retries", async () => {
    const { app } = setup({ insert: async () => Promise.reject(new Error("db down")) });
    const res = await app.inject({ method: "POST", url: "/webhooks/meta", payload: body, headers: { "content-type": "application/json", "x-hub-signature-256": sign(body) } });
    expect(res.statusCode).toBe(500);
  });
});
