import type { InvitationPreview } from "@ecom/contracts";
import { MailQuestion } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AuthHeading } from "@/components/auth/auth-card";
import { buttonVariants } from "@/components/ui/button-variants";
import { ApiError } from "@/lib/api-error";
import { getMe, serverApi } from "@/lib/api-server";
import { InviteAccept } from "./invite-accept";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.invite");
  return { title: t("accept") };
}

export default async function InvitePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await getTranslations("auth.invite");

  let preview: InvitationPreview | null = null;
  try {
    preview = await serverApi.call("previewInvitation", { params: { id } });
  } catch (error) {
    if (!(error instanceof ApiError) || (error.kind !== "notFound" && error.kind !== "validation")) throw error;
  }

  if (!preview) {
    return (
      <div className="flex flex-col">
        <AuthHeading icon={<MailQuestion />} title={t("notFoundTitle")} subtitle={t("notFound")} />
        <Link href="/login" className={buttonVariants({ variant: "secondary", size: "lg", block: true })}>
          {t("signInToAccept")}
        </Link>
      </div>
    );
  }

  let me = null;
  try {
    me = await getMe();
  } catch {
    me = null;
  }

  return <InviteAccept preview={preview} currentEmail={me?.user.email ?? null} />;
}
