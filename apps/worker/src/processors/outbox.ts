/**
 * Outbox relay (role "outbox"): publishes outbox_events rows written in tenant transactions to Centrifugo
 * (topic realtime) or BullMQ (topic queue), in creation order. Several relays can run: rows are claimed with
 * FOR UPDATE SKIP LOCKED. Cross-tenant platform work, so it runs under withSystem (CONVENTIONS §4.5).
 */
import type { JobsOptions } from "bullmq";
import { QUEUE_NAMES, type QueueName } from "@ecom/contracts";
import { and, asc, eq, isNull, lt, outboxEvents, sql, withSystem } from "@ecom/db";
import type { WorkerContext } from "../context.js";

const BATCH = 100;
const IDLE_MS = 250;
/** Realtime is best effort: give up after this many failed publishes. */
const MAX_REALTIME_ATTEMPTS = 5;
const MAX_QUEUE_ATTEMPTS = 50;

function queueOpts(raw: unknown): JobsOptions {
  if (!raw || typeof raw !== "object") return {};
  const o = raw as Record<string, unknown>;
  const out: JobsOptions = {};
  if (typeof o.jobId === "string") out.jobId = o.jobId;
  if (typeof o.delay === "number" && o.delay >= 0) out.delay = o.delay;
  if (typeof o.priority === "number" && o.priority >= 0) out.priority = Math.trunc(o.priority);
  if (o.deduplication && typeof o.deduplication === "object" && typeof (o.deduplication as { id?: unknown }).id === "string") {
    out.deduplication = o.deduplication as JobsOptions["deduplication"];
  }
  return out;
}

export class OutboxRelay {
  private running = false;
  private loop: Promise<void> | null = null;
  private wake: (() => void) | null = null;
  lastRunAt: Date | null = null;

  constructor(private readonly ctx: WorkerContext) {}

  start(): void {
    if (this.running) return;
    this.running = true;
    this.loop = this.run();
  }

  async stop(): Promise<void> {
    this.running = false;
    this.wake?.();
    await this.loop;
  }

  private async sleep(ms: number): Promise<void> {
    await new Promise<void>((resolve) => {
      const t = setTimeout(resolve, ms);
      this.wake = () => {
        clearTimeout(t);
        resolve();
      };
    });
    this.wake = null;
  }

  private async run(): Promise<void> {
    while (this.running) {
      try {
        const n = await this.relayBatch();
        this.lastRunAt = new Date();
        if (n < BATCH) await this.sleep(IDLE_MS);
      } catch (err) {
        this.ctx.log.error({ err: (err as Error).message }, "outbox relay batch failed");
        await this.sleep(2_000);
      }
    }
  }

  /** Relays one batch; returns the number of rows handled. */
  async relayBatch(): Promise<number> {
    const { ctx } = this;
    return withSystem(ctx.db, async (tx) => {
      const rows = await tx
        .select()
        .from(outboxEvents)
        .where(
          and(
            isNull(outboxEvents.publishedAt),
            lt(outboxEvents.attempts, MAX_QUEUE_ATTEMPTS),
            // Back off failed rows: retry after attempts × 2s (capped at 5 min).
            sql`(${outboxEvents.attempts} = 0 or ${outboxEvents.createdAt} < now() - least(${outboxEvents.attempts} * 2, 300) * interval '1 second')`,
          ),
        )
        .orderBy(asc(outboxEvents.createdAt), asc(outboxEvents.id))
        .limit(BATCH)
        .for("update", { skipLocked: true });

      for (const row of rows) {
        let ok = false;
        let error: string | null = null;
        try {
          if (row.topic === "realtime") {
            ok = await ctx.realtime.publish(row.destination, row.payload);
            if (!ok) error = "centrifugo publish failed";
          } else if (row.topic === "queue") {
            if (!QUEUE_NAMES.includes(row.destination as QueueName)) throw new Error(`unknown queue ${row.destination}`);
            const payload = row.payload as Record<string, unknown>;
            const hasEnvelope = "job" in payload;
            await ctx.producer.addUnknown(row.destination as QueueName, hasEnvelope ? payload.job : payload, hasEnvelope ? queueOpts(payload.opts) : {});
            ok = true;
          } else {
            throw new Error(`unknown outbox topic ${row.topic}`);
          }
        } catch (err) {
          error = (err as Error).message;
        }

        const giveUp = !ok && row.topic === "realtime" && row.attempts + 1 >= MAX_REALTIME_ATTEMPTS;
        // Invalid payloads never become valid: stop retrying them.
        const invalid = !ok && row.topic === "queue" && !!error && /invalid|unknown queue|ZodError|expected/i.test(error);
        await tx
          .update(outboxEvents)
          .set({
            attempts: sql`${outboxEvents.attempts} + 1`,
            error: error ? error.slice(0, 500) : null,
            ...(ok || giveUp || invalid ? { publishedAt: new Date() } : {}),
          })
          .where(eq(outboxEvents.id, row.id));
        if (!ok) ctx.log.warn({ outboxId: row.id, topic: row.topic, destination: row.destination, error, giveUp: giveUp || invalid }, "outbox relay failed");
      }
      return rows.length;
    });
  }
}
