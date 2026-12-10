import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { FlagsEditor } from "@/components/admin/flags-editor";
import { PageHeader } from "@/components/ui/page-header";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations({ locale: "en", namespace: "common.adminShell.pages.flags" });
  return { title: t("title") };
}

export default async function AdminFlagsEditorPage() {
  const t = await getTranslations({ locale: "en", namespace: "common.adminShell.pages.flags" });
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} description={t("description")} />
      <FlagsEditor />
    </div>
  );
}
