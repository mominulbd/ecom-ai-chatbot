import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageContainer } from "@/components/shell/page-container";
import { TeamView } from "./_components/team-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("team");
  return { title: t("title") };
}

export default function TeamPage() {
  return (
    <PageContainer>
      <TeamView />
    </PageContainer>
  );
}
