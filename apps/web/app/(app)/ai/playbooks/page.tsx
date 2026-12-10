import { Workflow } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { PlaybooksView } from "@/components/ai/playbooks/playbooks-view";
import { PageContainer } from "@/components/shell/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { PageSkeleton } from "@/components/ui/skeleton";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("ai.playbooks");
  return { title: t("title") };
}

export default async function PlaybooksPage() {
  const t = await getTranslations("ai.playbooks");
  const tc = await getTranslations("ai.common");
  return (
    <PageContainer className="flex flex-col gap-6">
      <PageHeader
        icon={<Workflow />}
        title={t("title")}
        description={t("description")}
        breadcrumbs={[{ label: tc("section"), href: "/ai/persona" }, { label: t("title") }]}
      />
      <Suspense fallback={<PageSkeleton />}>
        <PlaybooksView />
      </Suspense>
    </PageContainer>
  );
}
