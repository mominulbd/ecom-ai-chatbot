import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirectIfSignedIn } from "../redirect-if-signed-in";
import { LoginForm } from "./login-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.login");
  return { title: t("submit") };
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string; reset?: string; expired?: string }> }) {
  const sp = await searchParams;
  await redirectIfSignedIn(sp.next);
  return <LoginForm next={sp.next} notice={sp.reset ? "passwordReset" : sp.expired ? "sessionExpired" : undefined} googleError={sp.error === "google"} />;
}
