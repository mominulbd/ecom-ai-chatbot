import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LegalDocument } from "../privacy/_components/legal-document";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("legal.terms");
  return { title: t("title"), description: t("intro").slice(0, 160), alternates: { canonical: "/terms" } };
}

/** Public terms of service, Bangla + English. */
export default function TermsPage() {
  return <LegalDocument doc="terms" />;
}
