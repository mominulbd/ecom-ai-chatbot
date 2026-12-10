import { Brain, FlaskConical } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { KnowledgeView } from "@/components/ai/knowledge/knowledge-view";
import { PageContainer } from "@/components/shell/page-container";
import { buttonVariants } from "@/components/ui/button-variants";
import { PageHeader } from "@/components/ui/page-header";
import { PageSkeleton } from "@/components/ui/skeleton";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("knowledge");
  return { title: t("title") };
}

export default async function KnowledgePage() {
  const t = await getTranslations("knowledge");
  const tc = await getTranslations("ai.common");
  return (
    <PageContainer className="flex flex-col gap-6">
      <PageHeader
        icon={<Brain />}
        title={t("title")}
        description={t("description")}
        breadcrumbs={[{ label: tc("section"), href: "/ai/persona" }, { label: t("title") }]}
        actions={
          <Link href="/ai/test-lab" className={buttonVariants({ variant: "ai-subtle", size: "sm" })}>
            <FlaskConical className="size-4" />
            {t("testInLab")}
          </Link>
        }
      />
      <Suspense fallback={<PageSkeleton />}>
        <KnowledgeView />
      </Suspense>
    </PageContainer>
  );
}
