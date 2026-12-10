import { Package } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ProductsHeaderActions, ProductsView } from "@/components/commerce/products-view";
import { PageContainer } from "@/components/shell/page-container";
import { PageHeader } from "@/components/ui/page-header";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("catalog.list");
  return { title: t("title") };
}

export default async function ProductsPage() {
  const t = await getTranslations("catalog.list");
  return (
    <PageContainer wide>
      <div className="flex flex-col gap-6">
        <PageHeader icon={<Package />} title={t("title")} description={t("description")} actions={<ProductsHeaderActions />} />
        <ProductsView />
      </div>
    </PageContainer>
  );
}
