import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageContainer } from "@/components/shell/page-container";
import { ChannelsView } from "./_components/channels-view";
import { getMetaClientConfig } from "./_lib/meta-config";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("channels");
  return { title: t("title") };
}

export default function ChannelsPage() {
  return (
    <PageContainer>
      <ChannelsView meta={getMetaClientConfig()} />
    </PageContainer>
  );
}
