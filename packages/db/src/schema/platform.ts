import { sql } from "drizzle-orm";
import { boolean, index, integer, jsonb, pgTable, primaryKey, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { createdAt, pk, timestamps, tsz } from "./_helpers.js";
import { tutorialStatus, videoProvider } from "./enums.js";
import { users } from "./auth.js";
import { workspaces } from "./tenancy.js";

/** Global feature flags (platform table, no RLS). */
export const featureFlags = pgTable("feature_flags", {
  key: text("key").primaryKey(),
  description: text("description").notNull().default(""),
  enabled: boolean("enabled").notNull().default(false),
  rolloutPercent: integer("rollout_percent").notNull().default(100),
  isKillSwitch: boolean("is_kill_switch").notNull().default(false),
  updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
  ...timestamps(),
});

/** Per-workspace overrides (platform-managed; no RLS). */
export const featureFlagOverrides = pgTable(
  "feature_flag_overrides",
  {
    flagKey: text("flag_key")
      .notNull()
      .references(() => featureFlags.key, { onDelete: "cascade", onUpdate: "cascade" }),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    enabled: boolean("enabled").notNull(),
    reason: text("reason"),
    updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
    ...timestamps(),
  },
  (t) => [primaryKey({ columns: [t.flagKey, t.workspaceId] }), index("flag_overrides_ws_idx").on(t.workspaceId)],
);

/** Bangla setup video tutorials (platform content). */
export const tutorials = pgTable(
  "tutorials",
  {
    id: pk(),
    slug: text("slug").notNull(),
    titleBn: text("title_bn").notNull(),
    titleEn: text("title_en").notNull(),
    descriptionBn: text("description_bn").notNull().default(""),
    descriptionEn: text("description_en").notNull().default(""),
    category: text("category").notNull(),
    videoProvider: videoProvider("video_provider").notNull().default("youtube"),
    videoUrl: text("video_url").notNull(),
    thumbnailUrl: text("thumbnail_url"),
    durationSec: integer("duration_sec").notNull(),
    position: integer("position").notNull().default(0),
    placementKey: text("placement_key"),
    status: tutorialStatus("status").notNull().default("draft"),
    isNewUntil: tsz("is_new_until"),
    ...timestamps(),
  },
  (t) => [uniqueIndex("tutorials_slug_uq").on(t.slug), index("tutorials_status_pos_idx").on(t.status, t.category, t.position)],
);

/**
 * Transactional outbox: rows written in the same transaction as the domain change; the worker
 * "outbox" role relays them to Centrifugo (topic realtime) or BullMQ (topic queue), then marks published.
 */
export const outboxEvents = pgTable(
  "outbox_events",
  {
    id: pk(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    /** realtime | queue */
    topic: text("topic").notNull(),
    /** Centrifugo channel or BullMQ queue name. */
    destination: text("destination").notNull(),
    eventType: text("event_type").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    attempts: integer("attempts").notNull().default(0),
    error: text("error"),
    createdAt: createdAt(),
    publishedAt: tsz("published_at"),
  },
  (t) => [index("outbox_unpublished_idx").on(t.createdAt).where(sql`${t.publishedAt} is null`)],
);
