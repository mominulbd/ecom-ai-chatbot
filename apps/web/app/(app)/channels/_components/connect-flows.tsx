"use client";

import type { ConnectResult, FacebookPagesResponse } from "@ecom/contracts";
import { useTranslations } from "next-intl";
import * as React from "react";
import { ChannelIcon } from "@/components/ui/channel-icon";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { useErrorMessage } from "@/hooks/use-api-error";
import { useApiMutation, useInvalidate } from "@/lib/query";
import type { ConnectFlow } from "../_lib/channel-meta";
import type { MetaClientConfig } from "../_lib/meta-config";
import { isOAuthBridgeMessage, openOAuthPopup, type OAuthBridgeMessage } from "../_lib/oauth-bridge";
import { FacebookPagePicker } from "./facebook-page-picker";
import { WhatsAppSignupDialog } from "./whatsapp-signup-dialog";

interface ConnectFlowsValue {
  start: (flow: ConnectFlow) => void;
  /** Flow currently in progress (button spinners). */
  pending: ConnectFlow | null;
  meta: MetaClientConfig;
}

const ConnectFlowsContext = React.createContext<ConnectFlowsValue | null>(null);

export function useConnectFlows(): ConnectFlowsValue {
  const ctx = React.useContext(ConnectFlowsContext);
  if (!ctx) throw new Error("useConnectFlows must be used inside <ConnectFlowsProvider>");
  return ctx;
}

/** Shared success handling for every connect path. */
export function useConnectedToast() {
  const t = useTranslations("channels.toasts");
  const invalidate = useInvalidate();
  return React.useCallback(
    (result: ConnectResult) => {
      toast.success(t("connected", { count: result.items.length }));
      void invalidate("listChannels", "homeSetup");
    },
    [invalidate, t],
  );
}

/**
 * Owns the Facebook / Instagram OAuth popups, the Facebook Page picker and the WhatsApp Embedded Signup dialog.
 * OAuth runs in a popup that lands on /channels/connect/{provider} and posts the code back here; if the popup
 * is blocked we fall back to a full-page redirect (the callback page then finishes the flow itself).
 */
export function ConnectFlowsProvider({ meta, children }: { meta: MetaClientConfig; children: React.ReactNode }) {
  const t = useTranslations("channels");
  const tc = useTranslations("common.actions");
  const errorMessage = useErrorMessage();
  const onConnected = useConnectedToast();
  const [pending, setPending] = React.useState<ConnectFlow | null>(null);
  const [picker, setPicker] = React.useState<FacebookPagesResponse | null>(null);
  const [waOpen, setWaOpen] = React.useState(false);
  const popupRef = React.useRef<Window | null>(null);

  const fbStart = useApiMutation("facebookOAuthStart");
  const igStart = useApiMutation("instagramOAuthStart");
  const fbCallback = useApiMutation("facebookOAuthCallback");
  const igConnect = useApiMutation("instagramConnect");

  const fail = React.useCallback(
    (error: unknown) => {
      setPending(null);
      toast.error(t("toasts.connectFailed"), { description: errorMessage(error) });
    },
    [errorMessage, t],
  );

  const handleBridge = React.useCallback(
    (msg: OAuthBridgeMessage) => {
      popupRef.current = null;
      if (msg.error || !msg.code || !msg.state) {
        setPending(null);
        toast.info(msg.error ? t("callback.cancelled") : t("callback.missingCode"));
        return;
      }
      if (msg.provider === "facebook") {
        fbCallback.mutate(
          { body: { code: msg.code, state: msg.state } },
          {
            onSuccess: (data) => {
              setPending(null);
              setPicker(data);
            },
            onError: fail,
          },
        );
      } else {
        igConnect.mutate(
          { body: { code: msg.code, state: msg.state, enableComments: true } },
          {
            onSuccess: (result) => {
              setPending(null);
              onConnected(result);
            },
            onError: fail,
          },
        );
      }
    },
    [fail, fbCallback, igConnect, onConnected, t],
  );

  React.useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (isOAuthBridgeMessage(event)) handleBridge(event.data);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [handleBridge]);

  // Reset the spinner if the user closes the popup without finishing.
  React.useEffect(() => {
    if (pending !== "facebook" && pending !== "instagram") return;
    const timer = window.setInterval(() => {
      const popup = popupRef.current;
      if (popup && popup.closed && !fbCallback.isPending && !igConnect.isPending) {
        popupRef.current = null;
        setPending((p) => (p === "facebook" || p === "instagram" ? null : p));
      }
    }, 800);
    return () => window.clearInterval(timer);
  }, [pending, fbCallback.isPending, igConnect.isPending]);

  const start = React.useCallback(
    (flow: ConnectFlow) => {
      if (flow === "whatsapp") {
        setWaOpen(true);
        return;
      }
      const popup = openOAuthPopup();
      popupRef.current = popup;
      setPending(flow);
      const mutation = flow === "facebook" ? fbStart : igStart;
      mutation.mutate(
        { body: { returnTo: "/channels" } },
        {
          onSuccess: ({ url }) => {
            if (!popup || popup.closed) {
              toast.info(t("toasts.popupBlocked"));
              window.location.assign(url);
              return;
            }
            popup.location.href = url;
            popup.focus();
          },
          onError: (error) => {
            popup?.close();
            fail(error);
          },
        },
      );
    },
    [fail, fbStart, igStart, t],
  );

  const value = React.useMemo(() => ({ start, pending, meta }), [start, pending, meta]);

  return (
    <ConnectFlowsContext.Provider value={value}>
      {children}

      <Dialog open={picker !== null} onOpenChange={(open) => !open && setPicker(null)}>
        <DialogContent size="lg" closeLabel={tc("close")}>
          <DialogHeader icon={<ChannelIcon channel="facebook" size={20} />}>
            <DialogTitle>{t("facebook.pickerTitle")}</DialogTitle>
            <DialogDescription className="sr-only">{t("facebook.pickerDescription")}</DialogDescription>
          </DialogHeader>
          <DialogBody>
            {picker ? (
              <FacebookPagePicker
                data={picker}
                cancelLabel={tc("cancel")}
                onCancel={() => setPicker(null)}
                onRetry={() => {
                  setPicker(null);
                  start("facebook");
                }}
                onConnected={(result) => {
                  setPicker(null);
                  onConnected(result);
                }}
              />
            ) : null}
          </DialogBody>
        </DialogContent>
      </Dialog>

      <WhatsAppSignupDialog
        open={waOpen}
        onOpenChange={setWaOpen}
        meta={meta}
        onConnected={(result) => {
          setWaOpen(false);
          onConnected(result);
        }}
      />
    </ConnectFlowsContext.Provider>
  );
}
