import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LegalDocument } from "../privacy/_components/legal-document";
import { StatusLookupForm } from "./_components/status-lookup-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("legal.dataDeletion");
  return { title: t("title"), description: t("intro").slice(0, 160), alternates: { canonical: "/data-deletion" } };
}

/**
 * Data deletion instructions (Meta App Review: "User data deletion" → Data Deletion Instructions URL).
 * The Meta data-deletion callback returns `/data-deletion/status?code=<confirmation_code>` as its status URL.
 */
export default function DataDeletionPage() {
  return (
    <LegalDocument
      doc="dataDeletion"
      aside={
        <div className="rounded-2xl border border-brand/20 bg-surface p-5 shadow-sm ring-1 ring-brand/5">
          <StatusLookupForm />
        </div>
      }
    />
  );
}
