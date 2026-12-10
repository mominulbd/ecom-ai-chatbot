"use client";

import type { ConnectResult, FacebookPagesResponse } from "@ecom/contracts";
import { AlertTriangle, CheckCircle2, MessageSquareText, RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChannelIcon } from "@/components/ui/channel-icon";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState } from "@/components/ui/empty-state";
import { Switch } from "@/components/ui/switch";
import { useErrorMessage } from "@/hooks/use-api-error";
import { useApiMutation } from "@/lib/query";
import { cn } from "@/lib/utils";

export interface FacebookPagePickerProps {
  data: FacebookPagesResponse;
  onConnected: (result: ConnectResult) => void;
  onRetry?: () => void;
  onCancel?: () => void;
  cancelLabel?: string;
}

/** Page list returned by the FLB callback: pick Pages, toggle comments, connect. */
export function FacebookPagePicker({ data, onConnected, onRetry, onCancel, cancelLabel }: FacebookPagePickerProps) {
  const t = useTranslations("channels.facebook");
  const errorMessage = useErrorMessage();
  const selectable = React.useMemo(() => data.pages.filter((p) => !p.connectedElsewhere && !p.missingPermissions.includes("page_access_token")), [data.pages]);
  const [selected, setSelected] = React.useState<Set<string>>(() => new Set(selectable.filter((p) => !p.alreadyConnected).slice(0, 1).map((p) => p.pageId)));
  const [enableComments, setEnableComments] = React.useState(true);
  const connect = useApiMutation("facebookConnectPages", { onSuccess: onConnected });

  const toggle = (id: string, on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  if (data.pages.length === 0) {
    return (
      <EmptyState
        size="sm"
        tone="neutral"
        icon={<AlertTriangle />}
        title={t("noPagesTitle")}
        description={t("noPagesDescription")}
        actions={
          onRetry ? (
            <Button variant="secondary" size="sm" leftIcon={<RotateCcw />} onClick={onRetry}>
              {t("tryAgain")}
            </Button>
          ) : null
        }
      />
    );
  }

  const allSelected = selectable.length > 0 && selectable.every((p) => selected.has(p.pageId));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-13 text-fg-secondary">{t("pickerDescription")}</p>
        {selectable.length > 1 ? (
          <button
            type="button"
            className="shrink-0 text-13 font-medium text-fg-link hover:underline"
            onClick={() => setSelected(allSelected ? new Set() : new Set(selectable.map((p) => p.pageId)))}
          >
            {t("selectAll")}
          </button>
        ) : null}
      </div>

      <ul className="flex max-h-[44vh] flex-col gap-2 overflow-y-auto pe-1">
        {data.pages.map((page) => {
          const disabled = page.connectedElsewhere || page.missingPermissions.includes("page_access_token");
          const checked = selected.has(page.pageId);
          const missing = page.missingPermissions.filter((p) => p !== "page_access_token");
          return (
            <li key={page.pageId}>
              <label
                className={cn(
                  "group flex cursor-pointer items-center gap-3 rounded-xl border bg-surface px-3.5 py-3 transition-[border-color,box-shadow,background-color]",
                  checked ? "border-brand/50 bg-brand-subtle/40 shadow-[0_0_0_3px_var(--brand-primary-subtle)]" : "border-line hover:border-line-hover",
                  disabled && "cursor-not-allowed opacity-60",
                )}
              >
                <Checkbox checked={checked} disabled={disabled} onCheckedChange={(v) => toggle(page.pageId, v === true)} aria-label={page.name} />
                <Avatar name={page.name} src={page.pictureUrl} size="md" channel="facebook" shape="square" />
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="truncate text-sm font-semibold text-fg">{page.name}</span>
                  <span className="flex flex-wrap items-center gap-1.5 text-xs text-fg-tertiary">
                    {page.category ? <span>{page.category}</span> : null}
                    <span className="font-mono">{page.pageId}</span>
                  </span>
                  <span className="flex flex-wrap gap-1.5">
                    {page.alreadyConnected ? (
                      <Badge size="sm" tone="success" icon={<CheckCircle2 />}>
                        {t("alreadyConnected")}
                      </Badge>
                    ) : null}
                    {page.connectedElsewhere ? (
                      <Badge size="sm" tone="warning">
                        {t("connectedElsewhere")}
                      </Badge>
                    ) : null}
                    {missing.length > 0 ? (
                      <Badge size="sm" tone="danger" title={missing.join(", ")}>
                        {t("missingPermissions")}
                      </Badge>
                    ) : null}
                    {page.instagram ? (
                      <Badge size="sm" tone="outline" icon={<ChannelIcon channel="instagram" size={12} />}>
                        {t("instagramLinked", { username: page.instagram.username })}
                      </Badge>
                    ) : null}
                  </span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>

      <div className="rounded-xl border border-line bg-subtle px-4 py-3">
        <Switch
          checked={enableComments}
          onCheckedChange={setEnableComments}
          label={
            <span className="flex items-center gap-1.5">
              <MessageSquareText className="size-4 text-fg-tertiary" />
              {t("enableComments")}
            </span>
          }
          description={t("enableCommentsHint")}
        />
      </div>

      {connect.error ? <p className="rounded-lg bg-danger-subtle px-3 py-2 text-13 text-danger-text">{errorMessage(connect.error)}</p> : null}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {onCancel ? (
          <Button variant="ghost" onClick={onCancel} disabled={connect.isPending}>
            {cancelLabel}
          </Button>
        ) : null}
        <Button
          disabled={selected.size === 0}
          loading={connect.isPending}
          onClick={() => connect.mutate({ body: { connectSessionId: data.connectSessionId, pageIds: [...selected], enableComments } })}
        >
          {t("connectSelected", { count: selected.size })}
        </Button>
      </div>
    </div>
  );
}
