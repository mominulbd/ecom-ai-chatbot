import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ChannelHealthTable } from "@/components/admin/channel-health-table";
import { PageHeader } from "@/components/ui/page-header";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations({ locale: "en", namespace: "common.adminShell.pages.channels" });
  return { title: t("title") };
}

export default async function AdminChannelHealthTablePage() {
  const t = await getTranslations({ locale: "en", namespace: "common.adminShell.pages.channels" });
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} description={t("description")} />
      <ChannelHealthTable />
    </div>
  );
}
