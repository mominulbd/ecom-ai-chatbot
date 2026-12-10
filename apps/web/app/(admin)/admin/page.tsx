import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ActiveImpersonations } from "@/components/admin/active-impersonations";
import { AdminOverview } from "@/components/admin/admin-overview";
import { PageHeader } from "@/components/ui/page-header";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations({ locale: "en", namespace: "common.adminShell.pages.overview" });
  return { title: t("title") };
}

export default async function AdminOverviewPage() {
  const t = await getTranslations({ locale: "en", namespace: "common.adminShell.pages.overview" });
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} description={t("description")} />
      <ActiveImpersonations />
      <AdminOverview />
    </div>
  );
}
