import { MapPinned } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { DeliveryZonesSettings } from "@/components/commerce/delivery-zones-settings";
import { PageContainer } from "@/components/shell/page-container";
import { PageHeader } from "@/components/ui/page-header";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("orders.zones");
  return { title: t("title") };
}

export default async function DeliveryZonesPage() {
  const t = await getTranslations("orders.zones");
  const tl = await getTranslations("orders.list");
  return (
    <PageContainer>
      <div className="flex flex-col gap-6">
        <PageHeader
          breadcrumbs={[{ label: tl("title"), href: "/orders" }, { label: t("title") }]}
          icon={<MapPinned />}
          title={t("title")}
          description={t("description")}
        />
        <DeliveryZonesSettings />
      </div>
    </PageContainer>
  );
}
