import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ProductEditor } from "@/components/commerce/product-editor";
import { PageContainer } from "@/components/shell/page-container";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("catalog.editor");
  return { title: t("newTitle") };
}

export default function NewProductPage() {
  return (
    <PageContainer>
      <ProductEditor />
    </PageContainer>
  );
}
