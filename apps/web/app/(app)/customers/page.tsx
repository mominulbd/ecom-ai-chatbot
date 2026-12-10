import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { CustomersView } from "@/components/inbox/customers/customers-view";
import { PageContainer } from "@/components/shell/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { PageSkeleton } from "@/components/ui/skeleton";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("common.pages.customers");
  return { title: t("title") };
}

export default async function CustomersPage() {
  const t = await getTranslations("common.pages.customers");
  return (
    <PageContainer wide>
      <PageHeader title={t("title")} description={t("description")} />
      <Suspense fallback={<PageSkeleton />}>
        <CustomersView />
      </Suspense>
    </PageContainer>
  );
}
