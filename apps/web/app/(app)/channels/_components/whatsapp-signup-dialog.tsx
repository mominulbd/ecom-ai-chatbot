"use client";

import type { ConnectResult } from "@ecom/contracts";
import { CheckCircle2, Loader2, ShieldCheck, Smartphone, SmartphoneNfc } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChannelIcon } from "@/components/ui/channel-icon";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useErrorMessage } from "@/hooks/use-api-error";
import { useFormat } from "@/hooks/use-format";
import { useApiMutation } from "@/lib/query";
import { cn } from "@/lib/utils";
import { loadFacebookSdk, parseEmbeddedSignupMessage, type EmbeddedSignupSession, type FbSdk } from "../_lib/fb-sdk";
import type { MetaClientConfig } from "../_lib/meta-config";

type Mode = "coexistence" | "new";
type Phase = "idle" | "waiting" | "finishing";

export interface WhatsAppSignupDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  meta: MetaClientConfig;
  onConnected: (result: ConnectResult) => void;
}

/** Session info can arrive shortly after the login callback; wait this long for it. */
const SESSION_WAIT_MS = 12_000;

export function WhatsAppSignupDialog({ open, onOpenChange, meta, onConnected }: WhatsAppSignupDialogProps) {
  const t = useTranslations("channels.whatsapp");
  const tc = useTranslations("common.actions");
  const locale = useLocale() === "en" ? "en" : "bn";
  const errorMessage = useErrorMessage();
  const fmt = useFormat();
  const [mode, setMode] = React.useState<Mode>("coexistence");
  const [phase, setPhase] = React.useState<Phase>("idle");
  const [sdk, setSdk] = React.useState<FbSdk | null>(null);
  const [sdkError, setSdkError] = React.useState(false);
  const [problem, setProblem] = React.useState<string | null>(null);
  const sessionRef = React.useRef<EmbeddedSignupSession | null>(null);
  const sessionWaiters = React.useRef<Array<(s: EmbeddedSignupSession | null) => void>>([]);
  const signup = useApiMutation("whatsappEmbeddedSignup");

  // Preload the SDK when the dialog opens so FB.login runs inside the click (no popup blocking).
  React.useEffect(() => {
    if (!open || sdk || !meta.appId) return;
    let alive = true;
    setSdkError(false);
    loadFacebookSdk(meta.appId, meta.graphVersion, locale)
      .then((fb) => alive && setSdk(fb))
      .catch(() => alive && setSdkError(true));
    return () => {
      alive = false;
    };
  }, [open, sdk, meta.appId, meta.graphVersion, locale]);

  // Embedded Signup posts session info (WABA + phone number ids) via window messages.
  React.useEffect(() => {
    if (!open) return;
    const onMessage = (event: MessageEvent) => {
      const msg = parseEmbeddedSignupMessage(event);
      if (!msg) return;
      if (msg.kind === "finish") {
        sessionRef.current = msg.session;
        sessionWaiters.current.splice(0).forEach((resolve) => resolve(msg.session));
      } else {
        sessionWaiters.current.splice(0).forEach((resolve) => resolve(null));
        setPhase("idle");
        setProblem(msg.error && msg.error !== "missing_phone_number" ? msg.error : t("cancelled"));
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [open, t]);

  React.useEffect(() => {
    if (!open) {
      setPhase("idle");
      setProblem(null);
      sessionRef.current = null;
      signup.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const waitForSession = () =>
    new Promise<EmbeddedSignupSession | null>((resolve) => {
      if (sessionRef.current) return resolve(sessionRef.current);
      sessionWaiters.current.push(resolve);
      window.setTimeout(() => resolve(sessionRef.current), SESSION_WAIT_MS);
    });

  const start = () => {
    if (!sdk) return;
    setProblem(null);
    signup.reset();
    sessionRef.current = null;
    setPhase("waiting");
    sdk.login(
      (res) => {
        const code = res.authResponse?.code;
        if (!code) {
          setPhase("idle");
          setProblem(t("cancelled"));
          return;
        }
        setPhase("finishing");
        void waitForSession().then((session) => {
          if (!session) {
            setPhase("idle");
            setProblem(t("incomplete"));
            return;
          }
          signup.mutate(
            {
              body: {
                code,
                wabaId: session.wabaId,
                phoneNumberId: session.phoneNumberId,
                coexistence: session.coexistence || mode === "coexistence",
                ...(session.businessId ? { businessId: session.businessId } : {}),
              },
            },
            {
              onSuccess: (result) => {
                setPhase("idle");
                onConnected(result);
              },
              onError: () => setPhase("idle"),
            },
          );
        });
      },
      {
        config_id: meta.waConfigId,
        response_type: "code",
        override_default_response_type: true,
        extras: {
          setup: {},
          sessionInfoVersion: "3",
          ...(mode === "coexistence" ? { featureType: "whatsapp_business_app_onboarding" } : {}),
        },
      },
    );
  };

  const busy = phase !== "idle" || signup.isPending;
  const options: Array<{ value: Mode; icon: React.ReactNode; title: string; description: string; badge?: string }> = [
    { value: "coexistence", icon: <SmartphoneNfc />, title: t("coexistenceTitle"), description: t("coexistenceDescription"), badge: t("coexistenceBadge") },
    { value: "new", icon: <Smartphone />, title: t("newNumberTitle"), description: t("newNumberDescription") },
  ];

  return (
    <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)}>
      <DialogContent size="lg" closeLabel={tc("close")}>
        <DialogHeader icon={<ChannelIcon channel="whatsapp" size={20} />}>
          <DialogTitle>{t("dialogTitle")}</DialogTitle>
          <DialogDescription>{t("dialogDescription")}</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-5">
          <fieldset className="flex flex-col gap-2" disabled={busy}>
            <legend className="mb-2 text-13 font-medium text-fg">{t("modeLabel")}</legend>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {options.map((o) => {
                const active = mode === o.value;
                return (
                  <button
                    key={o.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setMode(o.value)}
                    className={cn(
                      "relative flex flex-col items-start gap-2 rounded-xl border p-4 text-start transition-[border-color,box-shadow,background-color] focus-visible:shadow-focus focus-visible:outline-none",
                      active ? "border-brand/60 bg-brand-subtle/40 shadow-[0_0_0_3px_var(--brand-primary-subtle)]" : "border-line bg-surface hover:border-line-hover",
                    )}
                  >
                    <span className="flex w-full items-center justify-between gap-2">
                      <span className={cn("flex size-9 items-center justify-center rounded-lg [&_svg]:size-[18px]", active ? "bg-brand text-white" : "bg-muted text-fg-secondary")}>
                        {o.icon}
                      </span>
                      {o.badge ? (
                        <Badge size="sm" tone="brand">
                          {o.badge}
                        </Badge>
                      ) : null}
                    </span>
                    <span className="text-sm font-semibold text-fg">{o.title}</span>
                    <span className="text-13 text-fg-secondary">{o.description}</span>
                    {active ? <CheckCircle2 className="absolute end-3 bottom-3 size-4 text-brand" /> : null}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="rounded-xl border border-line bg-subtle p-4">
            <p className="mb-2.5 flex items-center gap-2 text-13 font-semibold text-fg">
              <ShieldCheck className="size-4 text-brand-text" />
              {t("requirementsTitle")}
            </p>
            <ul className="flex flex-col gap-1.5 text-13 text-fg-secondary">
              {(mode === "new" ? (["req2", "req3"] as const) : (["req1", "req2", "req3"] as const)).map((k, i) => (
                <li key={k} className="flex gap-2">
                  <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-brand-subtle text-[10px] font-semibold text-brand-text">
                    {fmt.number(i + 1)}
                  </span>
                  {t(k)}
                </li>
              ))}
            </ul>
          </div>

          {sdkError ? <Alert tone="danger">{t("sdkFailed")}</Alert> : null}
          {problem ? <Alert tone="warning">{problem}</Alert> : null}
          {signup.error ? <Alert tone="danger">{errorMessage(signup.error)}</Alert> : null}
          {busy ? (
            <div className="flex items-center gap-3 rounded-xl border border-brand/20 bg-brand-subtle/50 px-4 py-3 text-13 font-medium text-brand-text" role="status">
              <Loader2 className="size-4 animate-spin" />
              {phase === "waiting" ? t("waiting") : t("finishing")}
            </div>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>
            {tc("cancel")}
          </Button>
          <Button onClick={start} disabled={!sdk || busy || !meta.waConfigId} loading={busy}>
            {!sdk && !sdkError ? t("loadingSdk") : t("start")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
