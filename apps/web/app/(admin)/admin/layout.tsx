import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import type * as React from "react";
import { AdminShell } from "@/components/admin/admin-shell";
import { loadMessages } from "@/i18n/messages";
import { getMe } from "@/lib/api-server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations({ locale: "en", namespace: "common.adminShell" });
  return { title: { template: `%s · ${t("title")}`, default: t("title") }, robots: { index: false, follow: false } };
}

/**
 * Admin console (platform staff only). Always English, separate desktop layout.
 * Gate: a signed-in user without a platform role gets a 404 (the console's existence is not advertised).
 * The API enforces the same rule on every /api/v1/admin/* call.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const me = await getMe();
  if (!me) redirect("/login?next=%2Fadmin");
  if (!me.platform) notFound();

  const messages = await loadMessages("en");
  const environment = process.env.APP_ENV ?? process.env.NODE_ENV ?? "production";

  return (
    <NextIntlClientProvider locale="en" messages={messages} timeZone="Asia/Dhaka">
      <AdminShell me={me} environment={environment}>
        {children}
      </AdminShell>
    </NextIntlClientProvider>
  );
}
