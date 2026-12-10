import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Id } from "@ecom/contracts";
import { TenantDetail } from "@/components/admin/tenant-detail";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations({ locale: "en", namespace: "common.adminShell.pages.tenantDetail" });
  return { title: t("title") };
}

export default async function AdminTenantDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!Id.safeParse(id).success) notFound();
  return <TenantDetail workspaceId={id} />;
}
