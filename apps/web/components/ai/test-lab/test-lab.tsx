"use client";

import type { MessagingChannel, ProductCard, TestLabTurn } from "@ecom/contracts";
import { AlertCircle, FlaskConical, Hand, ImageOff, RotateCcw, SendHorizontal, ShieldCheck, ShieldX, Wrench } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChannelIcon } from "@/components/ui/channel-icon";
import { ErrorState } from "@/components/ui/error-state";
import { IconButton } from "@/components/ui/icon-button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { useErrorMessage, useToastError } from "@/hooks/use-api-error";
import { useFormat } from "@/hooks/use-format";
import { api } from "@/lib/api";
import { ApiError } from "@/lib/api-error";
import { useApiQuery } from "@/lib/query";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { CHANNEL_BUBBLE, PhoneFrame } from "../shared/phone-frame";
import { TurnInspector } from "./inspector";

const CHANNELS: MessagingChannel[] = ["messenger", "instagram", "whatsapp"];
const SUGGESTIONS = ["price", "delivery", "banglish", "order", "human"] as const;

type Status = "loading" | "ready" | "error";

interface PendingSend {
  tempId: string;
  text: string;
  postbackPayload?: string;
  failed?: unknown;
}

function storageKey(workspaceId: string, channel: MessagingChannel) {
  return `ecom.testlab.${workspaceId}.${channel}`;
}

function mergeTurns(prev: TestLabTurn[], incoming: TestLabTurn[]): TestLabTurn[] {
  const byId = new Map(prev.map((t) => [t.id, t]));
  for (const t of incoming) byId.set(t.id, t);
  return [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

function ProductCards({ products }: { products: ProductCard[] }) {
  const fmt = useFormat();
  const t = useTranslations("testlab.chat");
  return (
    <div className="scrollbar-none -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
      {products.map((p) => (
        <div key={`${p.productId}-${p.variantId ?? ""}`} className="flex w-40 shrink-0 flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-xs">
          <div className="flex aspect-square items-center justify-center bg-muted">
            {p.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- tenant media from S3/R2, not optimizable at build time
              <img src={p.imageUrl} alt={p.title} className="size-full object-cover" loading="lazy" />
            ) : (
              <ImageOff className="size-6 text-fg-tertiary" />
            )}
          </div>
          <div className="flex flex-col gap-0.5 p-2.5">
            <span className="line-clamp-2 text-13 font-medium text-fg">{p.title}</span>
            {p.subtitle ? <span className="truncate text-11 text-fg-tertiary">{p.subtitle}</span> : null}
            <span className="mt-1 flex items-center justify-between gap-1">
              <span className="text-sm font-semibold tabular">{fmt.bdt(p.priceMinor)}</span>
              <Badge size="sm" tone={p.inStock ? "success" : "danger"}>
                {p.inStock ? t("inStock") : t("outOfStock")}
              </Badge>
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}

function TypingDots() {
  return (
    <div className="flex justify-start">
      <div className="flex items-center gap-1 rounded-2xl rounded-es-md bg-muted px-3.5 py-3" aria-hidden>
        {[0, 150, 300].map((d) => (
          <span key={d} className="size-1.5 animate-bounce rounded-full bg-fg-tertiary" style={{ animationDelay: `${d}ms` }} />
        ))}
      </div>
    </div>
  );
}

export function TestLab() {
  const t = useTranslations("testlab");
  const tc = useTranslations("ai.common");
  const fmt = useFormat();
  const { workspace, workspaceId } = useSession();
  const errorMessage = useErrorMessage();
  const toastError = useToastError();
  const settings = useApiQuery("getAiSettings");

  const [channel, setChannel] = React.useState<MessagingChannel>("messenger");
  const [sessionId, setSessionId] = React.useState<string | null>(null);
  const [status, setStatus] = React.useState<Status>("loading");
  const [loadError, setLoadError] = React.useState<unknown>(null);
  const [turns, setTurns] = React.useState<TestLabTurn[]>([]);
  const [pending, setPending] = React.useState<PendingSend | null>(null);
  const [draft, setDraft] = React.useState("");
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [resetting, setResetting] = React.useState(false);
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  /** Loads the stored session for this channel, or creates a fresh one. */
  const openSession = React.useCallback(
    async (ch: MessagingChannel, opts: { fresh?: boolean } = {}) => {
      if (!workspaceId) return;
      setStatus("loading");
      setLoadError(null);
      setTurns([]);
      setSelectedId(null);
      setPending(null);
      const key = storageKey(workspaceId, ch);
      try {
        const stored = opts.fresh ? null : window.sessionStorage.getItem(key);
        if (stored) {
          try {
            const detail = await api.call("getTestSession", { params: { sessionId: stored } });
            if (detail.channel === ch) {
              setSessionId(detail.id);
              setTurns(mergeTurns([], detail.turns));
              setStatus("ready");
              return;
            }
          } catch (err) {
            // Expired (sessions live ~24h) or deleted: start a new one below.
            if (!(err instanceof ApiError) || (err.kind !== "notFound" && err.status !== 410)) throw err;
          }
        }
        const created = await api.call("createTestSession", { body: { channel: ch } });
        window.sessionStorage.setItem(key, created.id);
        setSessionId(created.id);
        setStatus("ready");
      } catch (err) {
        setLoadError(err);
        setStatus("error");
      }
    },
    [workspaceId],
  );

  React.useEffect(() => {
    void openSession(channel);
  }, [channel, openSession]);

  // Keep the newest message in view.
  React.useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [turns.length, pending]);

  const aiTurns = turns.filter((x) => x.role === "ai");
  const selected = (selectedId ? turns.find((x) => x.id === selectedId) : null) ?? aiTurns[aiTurns.length - 1] ?? null;
  const selectedIndex = selected ? aiTurns.findIndex((x) => x.id === selected.id) + 1 : null;
  const lastTurn = turns[turns.length - 1];

  async function send(text: string, postbackPayload?: string) {
    const body = text.trim();
    if (!sessionId || !body || (pending && !pending.failed)) return;
    const tempId = `tmp-${Date.now()}`;
    setPending({ tempId, text: body, postbackPayload });
    setDraft("");
    try {
      const res = await api.call("sendTestMessage", {
        params: { sessionId },
        body: postbackPayload ? { text: body, postbackPayload } : { text: body },
      });
      setTurns((prev) => mergeTurns(prev, res.turns));
      const newestAi = [...res.turns].reverse().find((x) => x.role === "ai");
      setSelectedId(newestAi?.id ?? null);
      setPending(null);
    } catch (err) {
      if (err instanceof ApiError && err.kind === "notFound") {
        toastError(t("sessionExpired"), err);
        void openSession(channel, { fresh: true });
        return;
      }
      setPending({ tempId, text: body, postbackPayload, failed: err });
    } finally {
      inputRef.current?.focus();
    }
  }

  async function reset() {
    if (!workspaceId) return;
    setResetting(true);
    try {
      if (sessionId) await api.call("deleteTestSession", { params: { sessionId } }).catch(() => undefined);
      window.sessionStorage.removeItem(storageKey(workspaceId, channel));
      await openSession(channel, { fresh: true });
    } finally {
      setResetting(false);
    }
  }

  const businessName = settings.data?.businessName ?? workspace?.name ?? "";
  const palette = CHANNEL_BUBBLE[channel];
  const busy = Boolean(pending && !pending.failed);

  const composer = (
    <form
      className="flex items-center gap-2 border-t border-line bg-surface px-3 py-2.5"
      onSubmit={(e) => {
        e.preventDefault();
        void send(draft);
      }}
    >
      <input
        ref={inputRef}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        maxLength={2000}
        disabled={status !== "ready" || busy}
        placeholder={t("chat.placeholder")}
        aria-label={t("chat.placeholder")}
        className="h-9 min-w-0 flex-1 rounded-full bg-muted px-4 text-sm text-fg outline-none placeholder:text-fg-tertiary focus-visible:shadow-focus disabled:opacity-60"
      />
      <IconButton
        type="submit"
        variant="primary"
        round
        size="md"
        label={t("chat.send")}
        icon={<SendHorizontal className="rtl:rotate-180" />}
        disabled={!draft.trim() || status !== "ready" || busy}
      />
    </form>
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SegmentedControl<MessagingChannel>
          label={t("channel")}
          value={channel}
          onValueChange={(c) => !busy && setChannel(c)}
          options={CHANNELS.map((c) => ({ value: c, label: tc(`channels.${c}`), icon: <ChannelIcon channel={c} size={14} /> }))}
        />
        <div className="flex items-center gap-2">
          <Badge tone="ai" icon={<FlaskConical />}>
            {t("sandbox")}
          </Badge>
          <Button variant="secondary" size="sm" leftIcon={<RotateCcw />} onClick={() => void reset()} loading={resetting} disabled={busy || status === "loading"}>
            {t("reset")}
          </Button>
        </div>
      </div>

      {settings.data && !settings.data.enabled ? (
        <Alert
          tone="info"
          action={
            <Link href="/ai/persona" className="text-13 font-medium text-fg-link hover:underline">
              {t("aiOffAction")}
            </Link>
          }
        >
          {t("aiOff")}
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[400px_minmax(0,1fr)]">
        <PhoneFrame channel={channel} title={businessName} subtitle={t("chat.subtitle")} footer={composer} height="680px">
          <div ref={scrollRef} className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-3 py-4" aria-live="polite">
            {status === "loading" ? (
              <div className="flex flex-col gap-3">
                <Skeleton className="ms-auto h-9 w-2/3 rounded-2xl" />
                <Skeleton className="h-16 w-3/4 rounded-2xl" />
                <Skeleton className="ms-auto h-9 w-1/2 rounded-2xl" />
              </div>
            ) : status === "error" ? (
              <ErrorState size="sm" error={loadError} onRetry={() => void openSession(channel, { fresh: true })} />
            ) : turns.length === 0 && !pending ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-4 px-2 text-center">
                <span className="flex size-12 items-center justify-center rounded-2xl bg-ai-subtle text-ai-text">
                  <FlaskConical className="size-6" />
                </span>
                <div className="flex flex-col gap-1">
                  <p className="text-sm font-semibold">{t("chat.emptyTitle")}</p>
                  <p className="text-13 text-fg-secondary">{t("chat.emptyDescription")}</p>
                </div>
                <div className="flex flex-col items-stretch gap-1.5 self-stretch">
                  {SUGGESTIONS.map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => void send(t(`suggestions.${k}`))}
                      className="rounded-full border border-line bg-surface px-3 py-1.5 text-13 text-fg-secondary shadow-xs transition-colors hover:border-ai/40 hover:bg-ai-subtle hover:text-ai-text focus-visible:shadow-focus focus-visible:outline-none"
                    >
                      {t(`suggestions.${k}`)}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {turns.map((turn) => {
                  if (turn.role === "system") {
                    return (
                      <div key={turn.id} className="mx-auto max-w-[92%] rounded-lg bg-surface/80 px-3 py-1.5 text-center text-11 leading-relaxed text-fg-tertiary shadow-xs">
                        {turn.text}
                      </div>
                    );
                  }
                  if (turn.role === "customer") {
                    return (
                      <div key={turn.id} className="flex flex-col items-end gap-0.5">
                        <div className={cn("max-w-[82%] whitespace-pre-line rounded-2xl rounded-ee-md px-3.5 py-2 text-sm leading-relaxed", palette.outgoing)}>
                          {turn.text}
                        </div>
                        <span className="text-[10px] text-fg-tertiary">{fmt.time(turn.createdAt)}</span>
                      </div>
                    );
                  }
                  const isSelected = selected?.id === turn.id;
                  const d = turn.debug;
                  const isLast = lastTurn?.id === turn.id;
                  return (
                    <div key={turn.id} className="flex flex-col items-start gap-1.5">
                      {turn.text ? (
                        <button
                          type="button"
                          onClick={() => setSelectedId(turn.id)}
                          className={cn(
                            "max-w-[86%] whitespace-pre-line rounded-2xl rounded-es-md px-3.5 py-2 text-start text-sm leading-relaxed transition-shadow focus-visible:shadow-focus focus-visible:outline-none",
                            palette.incoming,
                            isSelected && "ring-2 ring-ai/60",
                          )}
                        >
                          {turn.text}
                        </button>
                      ) : null}
                      {turn.products.length ? <ProductCards products={turn.products} /> : null}
                      {turn.quickReplies.length ? (
                        <div className="flex flex-wrap gap-1.5">
                          {turn.quickReplies.map((qr) => (
                            <button
                              key={qr.payload}
                              type="button"
                              disabled={!isLast || busy}
                              onClick={() => void send(qr.title, qr.payload)}
                              className="h-8 rounded-full border border-brand/40 bg-surface px-3 text-13 font-medium text-brand-text transition-colors hover:bg-brand-subtle focus-visible:shadow-focus focus-visible:outline-none disabled:opacity-50"
                            >
                              {qr.title}
                            </button>
                          ))}
                        </div>
                      ) : null}
                      {d ? (
                        <button
                          type="button"
                          onClick={() => setSelectedId(turn.id)}
                          className={cn(
                            "flex flex-wrap items-center gap-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-medium transition-colors focus-visible:shadow-focus focus-visible:outline-none",
                            isSelected ? "bg-ai-subtle text-ai-text" : "text-fg-tertiary hover:bg-hover",
                          )}
                          aria-label={t("chat.inspect")}
                        >
                          <span>{fmt.time(turn.createdAt)}</span>
                          <span className={cn("flex items-center gap-0.5", d.verifier.passed ? "text-success-text" : "text-danger-text")}>
                            {d.verifier.passed ? <ShieldCheck className="size-3" /> : <ShieldX className="size-3" />}
                            {d.verifier.passed ? t("chat.verified") : t("chat.notVerified")}
                          </span>
                          {d.toolCalls.length ? (
                            <span className="flex items-center gap-0.5">
                              <Wrench className="size-3" />
                              {fmt.number(d.toolCalls.length)}
                            </span>
                          ) : null}
                          {d.needsHuman ? (
                            <span className="flex items-center gap-0.5 text-warning-text">
                              <Hand className="size-3" />
                              {t("chat.handoff")}
                            </span>
                          ) : null}
                        </button>
                      ) : null}
                    </div>
                  );
                })}
                {pending ? (
                  <div className="flex flex-col items-end gap-1">
                    <div className={cn("max-w-[82%] whitespace-pre-line rounded-2xl rounded-ee-md px-3.5 py-2 text-sm leading-relaxed", palette.outgoing, pending.failed ? "opacity-60" : "opacity-90")}>
                      {pending.text}
                    </div>
                    {pending.failed ? (
                      <div className="flex items-center gap-2 text-11 text-danger-text">
                        <AlertCircle className="size-3.5" />
                        <span>{errorMessage(pending.failed)}</span>
                        <button type="button" className="font-semibold underline" onClick={() => void send(pending.text, pending.postbackPayload)}>
                          {t("chat.retry")}
                        </button>
                      </div>
                    ) : null}
                  </div>
                ) : null}
                {busy ? <TypingDots /> : null}
              </>
            )}
          </div>
        </PhoneFrame>

        <div className="flex min-h-[480px] flex-col gap-4 lg:h-[680px]">
          <TurnInspector turn={selected} index={selectedIndex} />
        </div>
      </div>

      <p className="text-center text-xs text-fg-tertiary">{t("footnote")}</p>
    </div>
  );
}
