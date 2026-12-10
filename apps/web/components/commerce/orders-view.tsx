"use client";

import { InboxEvent, OrderStatus, RT_CHANNELS, type OrderListQuery, type OrderSource } from "@ecom/contracts";
import { CalendarRange, CheckCircle2, ClipboardList, PackageCheck, PenLine, Plus, SearchX, Sparkles, Truck, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ChannelIcon } from "@/components/ui/channel-icon";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Input } from "@/components/ui/input";
import { CursorPagination } from "@/components/ui/pagination";
import { SearchInput } from "@/components/ui/search-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { StatTile } from "@/components/ui/stat-tile";
import { Table, TableBody, TableCell, TableContainer, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useFormat } from "@/hooks/use-format";
import { useApiQuery, useInvalidate } from "@/lib/query";
import { useRealtimeChannel } from "@/lib/realtime";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { districtName } from "./commerce-utils";
import { OrderStatusBadge } from "./order-status-badge";

const PAGE_SIZE = 25;
type Tab = OrderStatus | "all";
const TABS: Tab[] = ["all", ...OrderStatus.options];
const SOURCES: OrderSource[] = ["messenger", "instagram", "whatsapp", "comment", "manual"];

export function SourceMark({ source, size = 16 }: { source: OrderSource; size?: number }) {
  const t = useTranslations("orders.source");
  if (source === "manual") {
    return (
      <span className="inline-flex items-center gap-1.5 text-13 text-fg-secondary">
        <PenLine className="size-3.5" aria-hidden />
        {t("manual")}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-13 text-fg-secondary">
      <ChannelIcon channel={source === "comment" ? "facebook" : source} size={size} />
      {t(source)}
    </span>
  );
}

export function OrdersView() {
  const t = useTranslations("orders.list");
  const fmt = useFormat();
  const router = useRouter();
  const invalidate = useInvalidate();
  const { workspaceId } = useSession();

  const [tab, setTab] = React.useState<Tab>("all");
  const [q, setQ] = React.useState("");
  const [source, setSource] = React.useState<OrderSource | "all">("all");
  const [from, setFrom] = React.useState("");
  const [to, setTo] = React.useState("");
  const [cursors, setCursors] = React.useState<Array<string | undefined>>([undefined]);
  const cursor = cursors[cursors.length - 1];
  const resetPaging = () => setCursors([undefined]);

  const query: OrderListQuery = {
    limit: PAGE_SIZE,
    ...(cursor ? { cursor } : {}),
    ...(tab !== "all" ? { status: tab } : {}),
    ...(q ? { q } : {}),
    ...(source !== "all" ? { source } : {}),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
  };
  const list = useApiQuery("listOrders", { query }, { placeholderData: (prev) => prev });
  const counts = useApiQuery("orderCounts");

  useRealtimeChannel(
    workspaceId ? RT_CHANNELS.inbox(workspaceId) : null,
    InboxEvent,
    (e) => {
      if (e.type === "order.upserted") void invalidate("listOrders", "orderCounts");
    },
    { onResync: () => void invalidate("listOrders", "orderCounts") },
  );

  const filtersActive = Boolean(q) || source !== "all" || Boolean(from) || Boolean(to);
  const allCount = counts.data ? Object.values(counts.data).reduce((s, n) => s + n, 0) : undefined;
  const pageTotal = list.data?.items.filter((o) => o.status !== "cancelled" && o.status !== "returned").reduce((s, o) => s + o.totalMinor, 0) ?? 0;

  const clearFilters = () => {
    setQ("");
    setSource("all");
    setFrom("");
    setTo("");
    resetPaging();
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label={t("tileDrafts")}
          value={counts.data ? fmt.number(counts.data.draft) : "—"}
          icon={<Sparkles />}
          accent="ai"
          loading={counts.isPending}
          footer={<span className="text-xs text-fg-tertiary">{t("tileDraftsHint")}</span>}
        />
        <StatTile label={t("tileConfirmed")} value={counts.data ? fmt.number(counts.data.confirmed + counts.data.packed) : "—"} icon={<ClipboardList />} accent="brand" loading={counts.isPending} footer={<span className="text-xs text-fg-tertiary">{t("tileConfirmedHint")}</span>} />
        <StatTile label={t("tileShipped")} value={counts.data ? fmt.number(counts.data.shipped) : "—"} icon={<Truck />} accent="info" loading={counts.isPending} footer={<span className="text-xs text-fg-tertiary">{t("tileShippedHint")}</span>} />
        <StatTile label={t("tileDelivered")} value={counts.data ? fmt.number(counts.data.delivered) : "—"} icon={<CheckCircle2 />} accent="success" loading={counts.isPending} footer={<span className="text-xs text-fg-tertiary">{t("tileDeliveredHint")}</span>} />
      </div>

      <Card className="flex flex-col gap-0 overflow-hidden p-0">
        <div className="overflow-x-auto border-b border-line px-4 pt-2">
          <Tabs
            value={tab}
            onValueChange={(v) => {
              setTab(v as Tab);
              resetPaging();
            }}
          >
            <TabsList>
              {TABS.map((s) => (
                <TabsTrigger key={s} value={s} count={s === "all" ? (allCount !== undefined ? fmt.number(allCount) : undefined) : counts.data ? fmt.number(counts.data[s]) : undefined}>
                  {s === "all" ? t("tabAll") : t(`tab.${s}`)}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </div>
        <div className="flex flex-col gap-3 p-3 lg:flex-row lg:items-center">
          <SearchInput
            placeholder={t("searchPlaceholder")}
            defaultValue={q}
            onDebouncedChange={(v) => {
              setQ(v.trim());
              resetPaging();
            }}
            shortcut="/"
            containerClassName="flex-1 lg:max-w-sm"
          />
          <div className="flex flex-1 flex-wrap items-center gap-2 lg:justify-end">
            <Select
              value={source}
              onValueChange={(v) => {
                setSource(v as OrderSource | "all");
                resetPaging();
              }}
            >
              <SelectTrigger size="sm" className="w-40" aria-label={t("sourceFilter")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("sourceAll")}</SelectItem>
                {SOURCES.map((s) => (
                  <SelectItem key={s} value={s}>
                    <SourceMark source={s} size={14} />
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="flex items-center gap-1.5">
              <CalendarRange className="size-4 text-fg-tertiary" aria-hidden />
              <Input
                type="date"
                size="sm"
                aria-label={t("from")}
                value={from}
                max={to || undefined}
                className="w-36"
                onChange={(e) => {
                  setFrom(e.target.value);
                  resetPaging();
                }}
              />
              <span className="text-fg-tertiary">–</span>
              <Input
                type="date"
                size="sm"
                aria-label={t("to")}
                value={to}
                min={from || undefined}
                className="w-36"
                onChange={(e) => {
                  setTo(e.target.value);
                  resetPaging();
                }}
              />
            </div>
            {filtersActive ? (
              <Button variant="ghost" size="sm" leftIcon={<X />} onClick={clearFilters}>
                {t("clearFilters")}
              </Button>
            ) : null}
          </div>
        </div>

        {list.isPending ? (
          <div className="flex flex-col gap-2 border-t border-line p-4">
            {Array.from({ length: 8 }, (_, i) => (
              <Skeleton key={i} className="h-11 w-full" />
            ))}
          </div>
        ) : list.isError ? (
          <div className="border-t border-line p-6">
            <ErrorState error={list.error} onRetry={() => void list.refetch()} retrying={list.isFetching} />
          </div>
        ) : list.data.items.length === 0 ? (
          <div className="border-t border-line py-10">
            {filtersActive || tab !== "all" ? (
              <EmptyState
                icon={<SearchX />}
                tone="neutral"
                title={t("noResultsTitle")}
                description={t("noResultsDescription")}
                actions={
                  filtersActive ? (
                    <Button variant="secondary" size="sm" onClick={clearFilters}>
                      {t("clearFilters")}
                    </Button>
                  ) : null
                }
              />
            ) : (
              <EmptyState
                size="lg"
                icon={<PackageCheck />}
                title={t("emptyTitle")}
                description={t("emptyDescription")}
                actions={
                  <Link href="/orders/new" className={buttonVariants({})}>
                    <Plus />
                    {t("newOrder")}
                  </Link>
                }
              />
            )}
          </div>
        ) : (
          <div className={cn("border-t border-line transition-opacity", list.isPlaceholderData && "opacity-60")}>
            <TableContainer className="rounded-none border-0 shadow-none">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("colOrder")}</TableHead>
                    <TableHead>{t("colCustomer")}</TableHead>
                    <TableHead>{t("colItems")}</TableHead>
                    <TableHead>{t("colSource")}</TableHead>
                    <TableHead align="end">{t("colTotal")}</TableHead>
                    <TableHead>{t("colStatus")}</TableHead>
                    <TableHead align="end">{t("colCreated")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {list.data.items.map((o) => (
                    <TableRow key={o.id} interactive onClick={() => router.push(`/orders/${o.id}`)}>
                      <TableCell>
                        <Link href={`/orders/${o.id}`} className="font-mono text-13 font-semibold text-fg hover:text-fg-link" onClick={(e) => e.stopPropagation()}>
                          #{o.number}
                        </Link>
                        {o.createdByType === "ai" ? (
                          <Badge tone="ai" size="sm" className="ms-2" icon={<Sparkles />}>
                            AI
                          </Badge>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <div className="flex min-w-0 flex-col">
                          <span className="truncate font-medium">{o.customerName}</span>
                          <span className="font-mono text-xs text-fg-tertiary">
                            {o.customerPhone}
                            {o.district ? <span className="font-sans"> · {districtName(o.district, fmt.locale)}</span> : null}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="max-w-[220px]">
                        <span className="line-clamp-1 text-13">{o.firstItemName ?? "—"}</span>
                        <span className="text-xs text-fg-tertiary">{t("itemCount", { count: fmt.number(o.itemCount) })}</span>
                      </TableCell>
                      <TableCell>
                        <SourceMark source={o.source} />
                      </TableCell>
                      <TableCell align="end" className="font-semibold">
                        {fmt.bdt(o.totalMinor)}
                      </TableCell>
                      <TableCell>
                        <OrderStatusBadge status={o.status} size="sm" />
                      </TableCell>
                      <TableCell align="end" className="whitespace-nowrap text-13 text-fg-tertiary">
                        {fmt.relative(o.createdAt)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
            <div className="flex flex-col gap-2 border-t border-line px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-13 text-fg-secondary">
                {t("pageTotal")} <span className="tabular font-semibold text-fg">{fmt.bdt(pageTotal)}</span>
              </span>
              <CursorPagination
                hasPrevious={cursors.length > 1}
                hasNext={Boolean(list.data.nextCursor)}
                loading={list.isFetching}
                onPrevious={() => setCursors((c) => c.slice(0, -1))}
                onNext={() => list.data.nextCursor && setCursors((c) => [...c, list.data.nextCursor ?? undefined])}
                summary={t("pageSummary", { page: fmt.number(cursors.length) })}
              />
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
