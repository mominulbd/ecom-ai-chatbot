import { TutorialCategory, type Tutorial } from "@ecom/contracts";
import type { tutorials } from "@ecom/db";

/** DB row -> Tutorial DTO. Returns null for rows with a category the contracts don't know (skipped, never 500). */
export function toTutorialDto(r: typeof tutorials.$inferSelect, now: Date = new Date()): Tutorial | null {
  const category = TutorialCategory.safeParse(r.category);
  if (!category.success) return null;
  return {
    id: r.id,
    slug: r.slug,
    title: { bn: r.titleBn, en: r.titleEn },
    description: { bn: r.descriptionBn, en: r.descriptionEn },
    category: category.data,
    videoProvider: r.videoProvider,
    videoUrl: r.videoUrl,
    thumbnailUrl: r.thumbnailUrl,
    durationSec: r.durationSec,
    position: r.position,
    placementKey: r.placementKey,
    isNew: r.isNewUntil !== null && r.isNewUntil.getTime() > now.getTime(),
  };
}
