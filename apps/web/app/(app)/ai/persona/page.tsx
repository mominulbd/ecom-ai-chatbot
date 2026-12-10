import { Sparkles } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PersonaEditor } from "@/components/ai/persona/persona-editor";
import { PageContainer } from "@/components/shell/page-container";
import { PageHeader } from "@/components/ui/page-header";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("ai.persona");
  return { title: t("title") };
}

export default async function PersonaPage() {
  const t = await getTranslations("ai.persona");
  const tc = await getTranslations("ai.common");
  return (
    <PageContainer className="flex flex-col gap-6">
      <PageHeader
        icon={<Sparkles />}
        title={t("title")}
        description={t("description")}
        breadcrumbs={[{ label: tc("section"), href: "/ai/persona" }, { label: t("title") }]}
      />
      <PersonaEditor />
    </PageContainer>
  );
}
