import { Compass } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button-variants";

export default async function NotFound() {
  const t = await getTranslations("common.notFound");
  return (
    <main id="main" className="bg-grid flex min-h-dvh items-center justify-center px-6">
      <div className="flex max-w-md flex-col items-center gap-5 text-center">
        <div className="flex size-16 items-center justify-center rounded-2xl border border-line bg-surface text-brand-text shadow-sm">
          <Compass className="size-7" />
        </div>
        <p className="font-mono text-sm font-semibold text-brand-text">404</p>
        <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-fg-secondary">{t("description")}</p>
        <Link href="/" className={buttonVariants({ variant: "primary" })}>
          {t("home")}
        </Link>
      </div>
    </main>
  );
}
