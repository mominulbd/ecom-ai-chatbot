import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageContainer } from "@/components/shell/page-container";
import { TemplatesView } from "@/components/whatsapp-templates/templates-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("channels.templates");
  return { title: t("title") };
}

/** /channels/whatsapp/templates?channel=<connectionId> — WhatsApp message templates of a connection. */
export default async function WhatsAppTemplatesPage({ searchParams }: { searchParams: Promise<{ channel?: string | string[] }> }) {
  const { channel } = await searchParams;
  return (
    <PageContainer>
      <TemplatesView initialChannelId={typeof channel === "string" ? channel : null} />
    </PageContainer>
  );
}
