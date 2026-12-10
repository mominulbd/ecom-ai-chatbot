import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { PageContainer } from "@/components/shell/page-container";
import { PageSkeleton } from "@/components/ui/skeleton";
import { TutorialsBrowser } from "./_components/tutorials-browser";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("common.pages.tutorials");
  return { title: t("title") };
}

/** Help & Tutorials: Bangla setup videos by category with an in-page player (`?v=<slug>` deep link). */
export default function TutorialsPage() {
  return (
    <PageContainer>
      <Suspense fallback={<PageSkeleton />}>
        <TutorialsBrowser />
      </Suspense>
    </PageContainer>
  );
}
