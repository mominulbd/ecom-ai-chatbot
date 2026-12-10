import { getTranslations } from "next-intl/server";
import { PageContainer } from "@/components/shell/page-container";
import { PageSkeleton } from "@/components/ui/skeleton";

export default async function AppLoading() {
  const t = await getTranslations("common.states");
  return (
    <PageContainer>
      <PageSkeleton label={t("loading")} />
    </PageContainer>
  );
}
