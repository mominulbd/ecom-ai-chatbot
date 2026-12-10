"use client";

import { AlertTriangle, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { Button, buttonVariants } from "@/components/ui/button";

export default function RootError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations("common");
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main id="main" className="flex min-h-[70dvh] items-center justify-center px-6">
      <div className="flex max-w-md flex-col items-center gap-4 text-center">
        <div className="flex size-14 items-center justify-center rounded-full bg-danger-subtle text-danger-text">
          <AlertTriangle className="size-6" />
        </div>
        <h1 className="text-2xl font-semibold">{t("errorPage.title")}</h1>
        <p className="text-fg-secondary">{t("errorPage.description")}</p>
        {error.digest ? (
          <p className="font-mono text-xs text-fg-tertiary">
            {t("states.requestId")}: {error.digest}
          </p>
        ) : null}
        <div className="flex gap-2">
          <Button onClick={reset} leftIcon={<RefreshCw />}>
            {t("actions.retry")}
          </Button>
          <Link href="/" className={buttonVariants({ variant: "secondary" })}>
            {t("errorPage.home")}
          </Link>
        </div>
      </div>
    </main>
  );
}
