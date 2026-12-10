import { Inject, Injectable } from "@nestjs/common";
import { TutorialCategory, type TutorialsResponse } from "@ecom/contracts";
import { asc, eq, tutorials, type Database } from "@ecom/db";
import { DB } from "../../db/db.module.js";
import { toTutorialDto } from "./tutorial.mapper.js";

const CATEGORY_ORDER = TutorialCategory.options;
const CACHE_TTL_MS = 60_000;

/** Published Bangla setup videos (platform content, no tenant data, no RLS). */
@Injectable()
export class TutorialsService {
  private cache: { at: number; rows: (typeof tutorials.$inferSelect)[] } | null = null;

  constructor(@Inject(DB) private readonly db: Database) {}

  async listPublished(): Promise<TutorialsResponse> {
    const rows = await this.publishedRows();
    const now = new Date();
    const items = rows
      .map((r) => toTutorialDto(r, now))
      .filter((t): t is NonNullable<typeof t> => t !== null)
      .sort((a, b) => CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category) || a.position - b.position);
    return { items };
  }

  /** Short in-process cache: the list is hit by every Home and Tutorials page view and changes rarely. */
  private async publishedRows() {
    if (this.cache && Date.now() - this.cache.at < CACHE_TTL_MS) return this.cache.rows;
    const rows = await this.db
      .select()
      .from(tutorials)
      .where(eq(tutorials.status, "published"))
      .orderBy(asc(tutorials.position), asc(tutorials.createdAt));
    this.cache = { at: Date.now(), rows };
    return rows;
  }

  /** Called by the admin CMS after writes so merchants see changes immediately (same process). */
  invalidate(): void {
    this.cache = null;
  }
}
