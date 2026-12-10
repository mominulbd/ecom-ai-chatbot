import { MapPinned, Plus, ShoppingBag } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { OrdersView } from "@/components/commerce/orders-view";
import { PageContainer } from "@/components/shell/page-container";
import { buttonVariants } from "@/components/ui/button-variants";
import { PageHeader } from "@/components/ui/page-header";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("orders.list");
  return { title: t("title") };
}

export default async function OrdersPage() {
  const t = await getTranslations("orders.list");
  return (
    <PageContainer wide>
      <div className="flex flex-col gap-6">
        <PageHeader
          icon={<ShoppingBag />}
          title={t("title")}
          description={t("description")}
          actions={
            <div className="flex flex-wrap gap-2">
              <Link href="/orders/delivery-zones" className={buttonVariants({ variant: "ghost", size: "sm" })}>
                <MapPinned />
                {t("deliveryZones")}
              </Link>
              <Link href="/orders/new" className={buttonVariants({ size: "sm" })}>
                <Plus />
                {t("newOrder")}
              </Link>
            </div>
          }
        />
        <OrdersView />
      </div>
    </PageContainer>
  );
}
