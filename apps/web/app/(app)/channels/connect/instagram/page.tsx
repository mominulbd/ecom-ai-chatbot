import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { PageContainer } from "@/components/shell/page-container";
import { PageSkeleton } from "@/components/ui/skeleton";
import { OAuthCallback } from "../../_components/oauth-callback";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("channels.callback");
  return { title: t("instagramTitle") };
}

/** Meta OAuth redirect target (must be listed in the Meta app's Valid OAuth Redirect URIs). */
export default function InstagramCallbackPage() {
  return (
    <PageContainer>
      <Suspense fallback={<PageSkeleton />}>
        <OAuthCallback provider="instagram" />
      </Suspense>
    </PageContainer>
  );
}
