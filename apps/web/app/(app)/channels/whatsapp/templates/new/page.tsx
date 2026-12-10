import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageContainer } from "@/components/shell/page-container";
import { TemplateForm } from "@/components/whatsapp-templates/template-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("channels.templates.form");
  return { title: t("title") };
}

/** /channels/whatsapp/templates/new?channel=<connectionId> — create a template and submit it to Meta for review. */
export default async function NewWhatsAppTemplatePage({ searchParams }: { searchParams: Promise<{ channel?: string | string[] }> }) {
  const { channel } = await searchParams;
  return (
    <PageContainer>
      <TemplateForm initialChannelId={typeof channel === "string" ? channel : null} />
    </PageContainer>
  );
}
