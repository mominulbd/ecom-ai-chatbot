import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { OrderForm } from "@/components/commerce/order-form";
import { PageContainer } from "@/components/shell/page-container";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("orders.form");
  return { title: t("newTitle") };
}

/** /orders/new?conversationId=…&contactId=… prefills an order started from the inbox. */
export default async function NewOrderPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (typeof v === "string" && UUID.test(v) ? v : undefined);
  return (
    <PageContainer>
      <OrderForm conversationId={one(sp["conversationId"])} contactId={one(sp["contactId"])} />
    </PageContainer>
  );
}
