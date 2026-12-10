import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { HomeDashboard } from "@/components/home/home-dashboard";
import { PageContainer } from "@/components/shell/page-container";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("common.nav");
  return { title: t("home") };
}

export default function HomePage() {
  return (
    <PageContainer>
      <HomeDashboard />
    </PageContainer>
  );
}
