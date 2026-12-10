import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AiCostReport } from "@/components/admin/ai-cost-report";
import { PageHeader } from "@/components/ui/page-header";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations({ locale: "en", namespace: "common.adminShell.pages.aiCost" });
  return { title: t("title") };
}

export default async function AdminAiCostReportPage() {
  const t = await getTranslations({ locale: "en", namespace: "common.adminShell.pages.aiCost" });
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} description={t("description")} />
      <AiCostReport />
    </div>
  );
}
