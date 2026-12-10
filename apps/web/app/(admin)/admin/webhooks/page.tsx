import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { FailuresConsole } from "@/components/admin/failures-console";
import { PageHeader } from "@/components/ui/page-header";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations({ locale: "en", namespace: "common.adminShell.pages.webhooks" });
  return { title: t("title") };
}

export default async function AdminFailuresConsolePage() {
  const t = await getTranslations({ locale: "en", namespace: "common.adminShell.pages.webhooks" });
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} description={t("description")} />
      <FailuresConsole />
    </div>
  );
}
