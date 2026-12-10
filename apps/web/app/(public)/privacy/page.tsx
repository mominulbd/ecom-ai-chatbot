import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LegalDocument } from "./_components/legal-document";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("legal.privacy");
  return { title: t("title"), description: t("intro").slice(0, 160), alternates: { canonical: "/privacy" } };
}

/** Public privacy policy (Meta App Review requirement), Bangla + English. */
export default function PrivacyPage() {
  return <LegalDocument doc="privacy" />;
}
