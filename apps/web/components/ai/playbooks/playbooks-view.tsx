"use client";

import type { Playbook, PlaybookKey } from "@ecom/contracts";
import { Activity, ArrowRight, BellRing, Clock3, Hand, Lock, MessageSquareHeart, MessagesSquare, PackageCheck, ShoppingCart } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast";
import { useToastError } from "@/hooks/use-api-error";
import { useFormat } from "@/hooks/use-format";
import { useApiMutation, useApiQuery, useSetApiData } from "@/lib/query";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { CommentEditor } from "./comment-editor";
import { WelcomeEditor } from "./welcome-editor";

const ICONS: Record<PlaybookKey, React.ReactNode> = {
  welcome: <MessageSquareHeart />,
  comment_reply_dm: <MessagesSquare />,
};
/** L2 playbooks shown as "coming soon" so merchants see where this is going. */
const UPCOMING = [
  { key: "followUp", icon: <BellRing /> },
  { key: "orderConfirmation", icon: <PackageCheck /> },
  { key: "incompleteOrder", icon: <ShoppingCart /> },
  { key: "officeHours", icon: <Clock3 /> },
] as const;

function PlaybookCard({
  playbook,
  canEdit,
  active,
  onEdit,
}: {
  playbook: Playbook;
  canEdit: boolean;
  active: boolean;
  onEdit: () => void;
}) {
  const t = useTranslations("ai.playbooks");
  const fmt = useFormat();
  const toastError = useToastError();
  const setData = useSetApiData();
  const toggle = useApiMutation("updatePlaybook", {
    onMutate: (vars) => {
      const enabled = vars.body.enabled;
      setData("listPlaybooks", undefined, (old) =>
        old && enabled !== undefined ? { items: old.items.map((i) => (i.key === playbook.key ? { ...i, enabled } : i)) as Playbook[] } : old,
      );
    },
    onSuccess: (pb) => {
      setData("listPlaybooks", undefined, (old) => (old ? { items: old.items.map((i) => (i.key === pb.key ? pb : i)) } : old));
      toast.success(pb.enabled ? t("enabledToast", { name: t(`${pb.key}.name`) }) : t("disabledToast", { name: t(`${pb.key}.name`) }));
    },
    onError: (e) => {
      setData("listPlaybooks", undefined, (old) => (old ? { items: old.items.map((i) => (i.key === playbook.key ? playbook : i)) } : old));
      toastError(t("saveFailed"), e);
    },
  });

  return (
    <Card
      className={cn("flex flex-col gap-4 p-5 transition-[border-color,box-shadow]", active && "border-brand/40 shadow-sm")}
      tint={playbook.enabled ? "ai" : "none"}
    >
      <div className="flex items-start justify-between gap-3">
        <span
          className={cn(
            "flex size-11 shrink-0 items-center justify-center rounded-xl [&_svg]:size-5",
            playbook.enabled ? "bg-ai text-white shadow-sm" : "bg-muted text-fg-secondary",
          )}
        >
          {ICONS[playbook.key]}
        </span>
        <Switch
          tone="ai"
          checked={playbook.enabled}
          disabled={!canEdit || toggle.isPending}
          onCheckedChange={(v) => toggle.mutate({ params: { key: playbook.key }, body: { enabled: v } })}
          aria-label={t(`${playbook.key}.name`)}
        />
      </div>
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-base font-semibold">{t(`${playbook.key}.name`)}</h3>
          <Badge size="sm" tone={playbook.enabled ? "success" : "neutral"} dot>
            {playbook.enabled ? t("active") : t("inactive")}
          </Badge>
        </div>
        <p className="text-13 text-fg-secondary">{t(`${playbook.key}.summary`)}</p>
      </div>
      <div className="mt-auto flex items-center justify-between gap-3 border-t border-line-subtle pt-3">
        <div className="flex flex-col text-xs text-fg-tertiary">
          <span className="flex items-center gap-1.5">
            <Activity className="size-3.5" />
            {t("runs7d", { n: fmt.number(playbook.stats.runs7d) })}
          </span>
          <span>{playbook.stats.lastRunAt ? t("lastRun", { when: fmt.relative(playbook.stats.lastRunAt) }) : t("neverRun")}</span>
        </div>
        <Button variant={active ? "brand-subtle" : "secondary"} size="sm" rightIcon={<ArrowRight className="rtl:rotate-180" />} onClick={onEdit}>
          {canEdit ? t("edit") : t("view")}
        </Button>
      </div>
    </Card>
  );
}

export function PlaybooksView() {
  const t = useTranslations("ai.playbooks");
  const { can, workspace } = useSession();
  const canEdit = can("owner", "admin");
  const router = useRouter();
  const params = useSearchParams();
  const query = useApiQuery("listPlaybooks");
  const settings = useApiQuery("getAiSettings");
  const editorRef = React.useRef<HTMLDivElement>(null);

  const fromUrl = params.get("playbook");
  const tab: PlaybookKey = fromUrl === "comment_reply_dm" ? "comment_reply_dm" : "welcome";

  function select(key: PlaybookKey, scroll = false) {
    const sp = new URLSearchParams(params.toString());
    if (key === "welcome") sp.delete("playbook");
    else sp.set("playbook", key);
    const qs = sp.toString();
    router.replace(qs ? `?${qs}` : "?", { scroll: false });
    if (scroll) requestAnimationFrame(() => editorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  if (query.error) {
    return (
      <Card>
        <ErrorState error={query.error} onRetry={() => void query.refetch()} retrying={query.isFetching} />
      </Card>
    );
  }

  const businessName = settings.data?.businessName ?? workspace?.name ?? "";
  const items = query.data?.items;
  const welcome = items?.find((p): p is Extract<Playbook, { key: "welcome" }> => p.key === "welcome");
  const comment = items?.find((p): p is Extract<Playbook, { key: "comment_reply_dm" }> => p.key === "comment_reply_dm");

  return (
    <div className="flex flex-col gap-8">
      {settings.data && !settings.data.enabled ? <Alert tone="warning">{t("aiOff")}</Alert> : null}

      <section className="flex flex-col gap-3">
        <div className="grid gap-4 md:grid-cols-2">
          {!items
            ? Array.from({ length: 2 }, (_, i) => (
                <Card key={i} className="flex flex-col gap-4 p-5">
                  <Skeleton shape="block" className="size-11 rounded-xl" />
                  <Skeleton className="h-5 w-1/3" />
                  <Skeleton className="h-3 w-3/4" />
                  <Skeleton className="h-8 w-full" />
                </Card>
              ))
            : items.map((p) => <PlaybookCard key={p.key} playbook={p} canEdit={canEdit} active={tab === p.key} onEdit={() => select(p.key, true)} />)}
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {UPCOMING.map((u) => (
            <div key={u.key} className="flex items-center gap-3 rounded-xl border border-dashed border-line bg-subtle/50 px-4 py-3 opacity-80">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-fg-tertiary [&_svg]:size-4">{u.icon}</span>
              <div className="flex min-w-0 flex-col">
                <span className="truncate text-13 font-medium text-fg-secondary">{t(`upcoming.${u.key}`)}</span>
                <span className="flex items-center gap-1 text-11 text-fg-tertiary">
                  <Lock className="size-3" />
                  {t("comingSoon")}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section ref={editorRef} className="scroll-mt-6">
        <Tabs value={tab} onValueChange={(v) => select(v as PlaybookKey)}>
          <TabsList>
            <TabsTrigger value="welcome" icon={<MessageSquareHeart />}>
              {t("welcome.name")}
            </TabsTrigger>
            <TabsTrigger value="comment_reply_dm" icon={<MessagesSquare />}>
              {t("comment_reply_dm.name")}
            </TabsTrigger>
          </TabsList>
          <TabsContent value="welcome">
            {welcome ? (
              <WelcomeEditor playbook={welcome} businessName={businessName} canEdit={canEdit} />
            ) : (
              <Skeleton shape="block" className="h-96 rounded-xl" />
            )}
          </TabsContent>
          <TabsContent value="comment_reply_dm">
            {comment ? (
              <CommentEditor playbook={comment} businessName={businessName} canEdit={canEdit} />
            ) : (
              <Skeleton shape="block" className="h-96 rounded-xl" />
            )}
          </TabsContent>
        </Tabs>
        {!canEdit ? (
          <p className="mt-4 flex items-center gap-1.5 text-13 text-fg-tertiary">
            <Hand className="size-3.5" />
            {t("readOnly")}
          </p>
        ) : null}
      </section>
    </div>
  );
}
