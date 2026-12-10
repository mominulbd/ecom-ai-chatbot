import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { PageContainer } from "@/components/shell/page-container";
import { PageSkeleton } from "@/components/ui/skeleton";
import { SettingsView } from "./_components/settings-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("settings");
  return { title: t("title") };
}

export default function SettingsPage() {
  return (
    <PageContainer>
      {/* SettingsView reads ?tab= with useSearchParams, which needs a Suspense boundary. */}
      <Suspense fallback={<PageSkeleton />}>
        <SettingsView />
      </Suspense>
    </PageContainer>
  );
}
