import { FlaskConical } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { TestLab } from "@/components/ai/test-lab/test-lab";
import { PageContainer } from "@/components/shell/page-container";
import { PageHeader } from "@/components/ui/page-header";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("testlab");
  return { title: t("title") };
}

export default async function TestLabPage() {
  const t = await getTranslations("testlab");
  const tc = await getTranslations("ai.common");
  return (
    <PageContainer wide className="flex flex-col gap-6">
      <PageHeader
        icon={<FlaskConical />}
        title={t("title")}
        description={t("description")}
        breadcrumbs={[{ label: tc("section"), href: "/ai/persona" }, { label: t("title") }]}
      />
      <TestLab />
    </PageContainer>
  );
}
