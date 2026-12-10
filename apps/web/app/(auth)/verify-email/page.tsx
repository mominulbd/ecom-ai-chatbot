import { CheckCircle2, LinkIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AuthHeading } from "@/components/auth/auth-card";
import { buttonVariants } from "@/components/ui/button-variants";
import { safeRedirectPath } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.verifyEmail");
  return { title: t("successTitle") };
}

/** Landing page after Better Auth's /api/auth/verify-email redirect (`?error=` on failure). */
export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  const sp = await searchParams;
  const t = await getTranslations("auth.verifyEmail");
  if (sp.error) {
    return (
      <div className="flex flex-col">
        <AuthHeading icon={<LinkIcon />} title={t("errorTitle")} subtitle={t("errorDescription")} />
        <Link href="/login" className={buttonVariants({ size: "lg", block: true })}>
          {t("continue")}
        </Link>
      </div>
    );
  }
  return (
    <div className="flex flex-col">
      <AuthHeading icon={<CheckCircle2 />} title={t("successTitle")} subtitle={t("successDescription")} />
      <Link href={safeRedirectPath(sp.next, "/onboarding")} className={buttonVariants({ size: "lg", block: true })}>
        {t("continue")}
      </Link>
    </div>
  );
}
