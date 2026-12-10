"use client";

import { findDistrict, type ContactListItem, type EndpointQuery, type MessagingChannel } from "@ecom/contracts";
import { ChevronRight, SearchX, Users } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { ChannelIcon, CHANNEL_LABEL } from "@/components/ui/channel-icon";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { SearchInput } from "@/components/ui/search-input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableContainer, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useFormat, type Formatter } from "@/hooks/use-format";
import { useSession } from "@/lib/session";
import { useApiInfinite } from "../use-infinite-api";
import { CustomerDrawer } from "./customer-drawer";

type OrdersFilter = "any" | "with" | "without";

function ChannelStack({ channels }: { channels: MessagingChannel[] }) {
  return (
    <span className="inline-flex items-center gap-1">
      {channels.map((c) => (
        <span key={c} title={CHANNEL_LABEL[c]}>
          <ChannelIcon channel={c} variant="badge" size={18} />
        </span>
      ))}
    </span>
  );
}

function districtName(code: string | null, fmt: Formatter): string | null {
  if (!code) return null;
  const d = findDistrict(code);
  return d ? d[fmt.locale] : code;
}

export function CustomersView() {
  const t = useTranslations("inbox.customers");
  const fmt = useFormat();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const selected = searchParams.get("contact");
  const { workspaceId } = useSession();

  const [q, setQ] = React.useState("");
  const [channel, setChannel] = React.useState<MessagingChannel | "all">("all");
  const [orders, setOrders] = React.useState<OrdersFilter>("any");

  const query: Omit<NonNullable<EndpointQuery<"listContacts">>, "cursor"> = React.useMemo(
    () => ({
      limit: 30,
      ...(q ? { q } : {}),
      ...(channel !== "all" ? { channel } : {}),
      ...(orders !== "any" ? { hasOrders: orders === "with" ? "true" : "false" } : {}),
    }),
    [q, channel, orders],
  );
  const list = useApiInfinite("listContacts", { query }, { enabled: Boolean(workspaceId) });

  const open = React.useCallback(
    (id: string | null) => {
      const sp = new URLSearchParams(searchParams.toString());
      if (id) sp.set("contact", id);
      else sp.delete("contact");
      const qs = sp.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [router, pathname, searchParams],
  );

  const filtered = q !== "" || channel !== "all" || orders !== "any";

  return (
    <>
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
        <SearchInput
          containerClassName="lg:w-80"
          onDebouncedChange={(v) => setQ(v.trim())}
          placeholder={t("searchPlaceholder")}
          aria-label={t("searchPlaceholder")}
          shortcut="/"
        />
        <div className="flex flex-wrap items-center gap-2 lg:ms-auto">
          <SegmentedControl<MessagingChannel | "all">
            size="sm"
            label={t("channelLabel")}
            value={channel}
            onValueChange={setChannel}
            options={[
              { value: "all", label: t("allChannels") },
              { value: "messenger", label: "Messenger", icon: <ChannelIcon channel="messenger" size={12} /> },
              { value: "instagram", label: "Instagram", icon: <ChannelIcon channel="instagram" size={12} /> },
              { value: "whatsapp", label: "WhatsApp", icon: <ChannelIcon channel="whatsapp" size={12} /> },
            ]}
          />
          <SegmentedControl<OrdersFilter>
            size="sm"
            label={t("ordersLabel")}
            value={orders}
            onValueChange={setOrders}
            options={[
              { value: "any", label: t("orders.any") },
              { value: "with", label: t("orders.with") },
              { value: "without", label: t("orders.without") },
            ]}
          />
        </div>
      </div>

      {list.isLoading ? (
        <TableContainer>
          <div className="flex flex-col divide-y divide-line-subtle">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 px-4 py-3">
                <Skeleton shape="circle" className="size-9" />
                <div className="flex flex-1 flex-col gap-1.5">
                  <Skeleton className="h-3.5 w-40" />
                  <Skeleton className="h-3 w-24" />
                </div>
                <Skeleton className="hidden h-3.5 w-16 md:block" />
                <Skeleton className="hidden h-3.5 w-20 md:block" />
              </div>
            ))}
          </div>
        </TableContainer>
      ) : list.isError ? (
        <TableContainer>
          <ErrorState error={list.error} onRetry={() => void list.refetch()} retrying={list.isRefetching} />
        </TableContainer>
      ) : list.items.length === 0 ? (
        <TableContainer>
          {filtered ? (
            <EmptyState tone="neutral" icon={<SearchX />} title={t("noResults.title")} description={t("noResults.description")} />
          ) : (
            <EmptyState icon={<Users />} title={t("empty.title")} description={t("empty.description")} />
          )}
        </TableContainer>
      ) : (
        <>
          {/* Desktop table */}
          <TableContainer className="hidden md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("columns.customer")}</TableHead>
                  <TableHead>{t("columns.channels")}</TableHead>
                  <TableHead>{t("columns.district")}</TableHead>
                  <TableHead align="end">{t("columns.orders")}</TableHead>
                  <TableHead align="end">{t("columns.spent")}</TableHead>
                  <TableHead align="end">{t("columns.lastSeen")}</TableHead>
                  <TableHead className="w-8" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.items.map((c) => (
                  <Row key={c.id} c={c} fmt={fmt} selected={c.id === selected} onOpen={open} />
                ))}
              </TableBody>
            </Table>
          </TableContainer>

          {/* Mobile cards */}
          <ul className="flex flex-col gap-2 md:hidden">
            {list.items.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => open(c.id)}
                  className="flex w-full items-center gap-3 rounded-xl border border-line bg-surface px-3 py-3 text-start shadow-xs active:bg-hover"
                >
                  <Avatar name={c.name} src={c.avatarUrl} size="md" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-fg">{c.name}</p>
                    <p className="truncate font-mono text-11 text-fg-tertiary">{c.phone ?? t("noPhone")}</p>
                    <div className="mt-1">
                      <ChannelStack channels={c.channels} />
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-0.5">
                    <span className="text-13 font-semibold text-fg tabular">{fmt.bdt(c.totalSpentMinor)}</span>
                    <span className="text-11 text-fg-tertiary tabular">{t("ordersCount", { count: fmt.number(c.ordersCount) })}</span>
                  </div>
                </button>
              </li>
            ))}
          </ul>

          <div className="mt-4 flex items-center justify-between gap-3">
            <p className="text-xs text-fg-tertiary tabular">{t("showing", { count: fmt.number(list.items.length) })}</p>
            {list.hasNextPage ? (
              <Button size="sm" variant="secondary" loading={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>
                {t("loadMore")}
              </Button>
            ) : null}
          </div>
        </>
      )}

      <CustomerDrawer contactId={selected} onClose={() => open(null)} />
    </>
  );
}

function Row({ c, fmt, selected, onOpen }: { c: ContactListItem; fmt: Formatter; selected: boolean; onOpen: (id: string) => void }) {
  const t = useTranslations("inbox.customers");
  return (
    <TableRow
      interactive
      selected={selected}
      tabIndex={0}
      onClick={() => onOpen(c.id)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen(c.id);
        }
      }}
      className="group focus-visible:bg-hover focus-visible:outline-none"
    >
      <TableCell>
        <div className="flex items-center gap-3">
          <Avatar name={c.name} src={c.avatarUrl} size="sm" />
          <div className="min-w-0">
            <p className="truncate font-medium text-fg">{c.name}</p>
            <p className="truncate font-mono text-11 text-fg-tertiary">{c.phone ?? t("noPhone")}</p>
          </div>
        </div>
      </TableCell>
      <TableCell>
        <ChannelStack channels={c.channels} />
      </TableCell>
      <TableCell className="text-fg-secondary">{districtName(c.district, fmt) ?? <span className="text-fg-tertiary">—</span>}</TableCell>
      <TableCell align="end">{fmt.number(c.ordersCount)}</TableCell>
      <TableCell align="end" className="font-medium">
        {fmt.bdt(c.totalSpentMinor)}
      </TableCell>
      <TableCell align="end" className="text-fg-secondary">
        {c.lastSeenAt ? fmt.relative(c.lastSeenAt) : "—"}
      </TableCell>
      <TableCell className="w-8 px-2">
        <ChevronRight className="size-4 text-fg-tertiary opacity-0 transition-opacity group-hover:opacity-100 rtl:rotate-180" />
      </TableCell>
    </TableRow>
  );
}
