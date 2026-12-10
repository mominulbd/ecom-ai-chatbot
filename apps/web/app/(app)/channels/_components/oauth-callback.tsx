"use client";

import type { ConnectResult, FacebookPagesResponse } from "@ecom/contracts";
import { ArrowLeft, CheckCircle2, Loader2, XCircle } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";
import { buttonVariants } from "@/components/ui/button-variants";
import { Card } from "@/components/ui/card";
import { ChannelIcon } from "@/components/ui/channel-icon";
import { useErrorMessage } from "@/hooks/use-api-error";
import { useApiMutation } from "@/lib/query";
import { handOffToOpener } from "../_lib/oauth-bridge";
import { useConnectedToast } from "./connect-flows";
import { FacebookPagePicker } from "./facebook-page-picker";

type View =
  | { kind: "working" }
  | { kind: "handedOff" }
  | { kind: "picker"; data: FacebookPagesResponse }
  | { kind: "done"; result: ConnectResult }
  | { kind: "error"; message: string };

/**
 * Landing page for Meta OAuth redirects (/channels/connect/{facebook|instagram}).
 * Popup mode: hands code+state to the Channels page and closes. Redirect mode (popup blocked): finishes here.
 */
export function OAuthCallback({ provider }: { provider: "facebook" | "instagram" }) {
  const t = useTranslations("channels");
  const router = useRouter();
  const params = useSearchParams();
  const errorMessage = useErrorMessage();
  const onConnected = useConnectedToast();
  const [view, setView] = React.useState<View>({ kind: "working" });
  const started = React.useRef(false);

  const fbCallback = useApiMutation("facebookOAuthCallback");
  const igConnect = useApiMutation("instagramConnect");

  React.useEffect(() => {
    if (started.current) return;
    started.current = true;
    const code = params.get("code");
    const state = params.get("state");
    const error = params.get("error") ?? params.get("error_reason");
    if (handOffToOpener({ provider, code, state, error })) {
      setView({ kind: "handedOff" });
      return;
    }
    if (error) return setView({ kind: "error", message: t("callback.cancelled") });
    if (!code || !state) return setView({ kind: "error", message: t("callback.missingCode") });
    const onError = (e: unknown) => setView({ kind: "error", message: errorMessage(e) });
    if (provider === "facebook") {
      fbCallback.mutate({ body: { code, state } }, { onSuccess: (data) => setView({ kind: "picker", data }), onError });
    } else {
      igConnect.mutate(
        { body: { code, state, enableComments: true } },
        {
          onSuccess: (result) => {
            onConnected(result);
            setView({ kind: "done", result });
          },
          onError,
        },
      );
    }
  }, [errorMessage, fbCallback, igConnect, onConnected, params, provider, t]);

  const title = provider === "facebook" ? t("callback.facebookTitle") : t("callback.instagramTitle");

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 py-6">
      <div className="flex items-center gap-3">
        <span className="flex size-11 items-center justify-center rounded-xl border border-line bg-surface shadow-xs">
          <ChannelIcon channel={provider} size={22} />
        </span>
        <h1 className="text-xl font-semibold text-fg">{view.kind === "picker" ? t("facebook.pickerTitle") : title}</h1>
      </div>

      <Card className="p-6">
        {view.kind === "working" || view.kind === "handedOff" ? (
          <div className="flex flex-col items-center gap-3 py-8 text-center" role="status">
            <Loader2 className="size-8 animate-spin text-brand" />
            <p className="text-sm text-fg-secondary">{t("callback.working")}</p>
          </div>
        ) : null}

        {view.kind === "picker" ? (
          <FacebookPagePicker
            data={view.data}
            onConnected={(result) => {
              onConnected(result);
              setView({ kind: "done", result });
            }}
            onCancel={() => router.push("/channels")}
            cancelLabel={t("callback.back")}
          />
        ) : null}

        {view.kind === "done" ? (
          <div className="flex flex-col items-center gap-3 py-6 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-success-subtle text-success-text">
              <CheckCircle2 className="size-6" />
            </span>
            <p className="text-lg font-semibold text-fg">{t("callback.doneTitle")}</p>
            <p className="text-sm text-fg-secondary">{t("callback.doneDescription", { name: view.result.items.map((i) => i.name).filter((n, i, a) => a.indexOf(n) === i).join(", ") })}</p>
            <Link href="/channels" className={buttonVariants({ className: "mt-2" })}>
              {t("callback.back")}
            </Link>
          </div>
        ) : null}

        {view.kind === "error" ? (
          <div className="flex flex-col items-center gap-3 py-6 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-danger-subtle text-danger-text">
              <XCircle className="size-6" />
            </span>
            <p className="text-lg font-semibold text-fg">{t("callback.failed")}</p>
            <p className="max-w-md text-sm text-fg-secondary">{view.message}</p>
            <Link href="/channels" className={buttonVariants({ variant: "secondary", className: "mt-2" })}>
              <ArrowLeft className="rtl:rotate-180" />
              {t("callback.back")}
            </Link>
          </div>
        ) : null}
      </Card>
    </div>
  );
}
