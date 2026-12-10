"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { authClient } from "@/lib/auth-client";

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-[18px]">
      <path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.67-.22-2.45H12v4.63h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.8Z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.94-2.9l-3.88-3.01c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.28v3.1A11.99 11.99 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.29 14.29A7.2 7.2 0 0 1 4.91 12c0-.8.14-1.57.38-2.29v-3.1H1.28A11.99 11.99 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4.01-3.1Z" />
      <path fill="#EA4335" d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.69 1.28 6.61l4.01 3.1C6.23 6.88 8.88 4.77 12 4.77Z" />
    </svg>
  );
}

/** "Continue with Google" — Better Auth social sign-in (redirect flow). */
export function GoogleButton({ callbackURL, newUserCallbackURL }: { callbackURL: string; newUserCallbackURL?: string }) {
  const t = useTranslations("auth");
  const [loading, setLoading] = useState(false);
  return (
    <Button
      variant="secondary"
      size="lg"
      block
      loading={loading}
      leftIcon={<GoogleMark />}
      onClick={async () => {
        setLoading(true);
        const origin = window.location.origin;
        const { error } = await authClient.signIn.social({
          provider: "google",
          callbackURL: `${origin}${callbackURL}`,
          newUserCallbackURL: `${origin}${newUserCallbackURL ?? "/onboarding"}`,
          errorCallbackURL: `${origin}/login?error=google`,
        });
        if (error) {
          setLoading(false);
          toast.error(t("googleError"));
        }
      }}
    >
      {t("google")}
    </Button>
  );
}

export function AuthDivider({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3 text-xs text-fg-tertiary" role="separator">
      <span className="h-px flex-1 bg-line" />
      {label}
      <span className="h-px flex-1 bg-line" />
    </div>
  );
}
