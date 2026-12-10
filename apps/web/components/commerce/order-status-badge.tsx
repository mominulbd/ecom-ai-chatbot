"use client";

import type { OrderStatus } from "@ecom/contracts";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { ORDER_STATUS_TONE } from "./commerce-utils";

export function OrderStatusBadge({ status, size = "md", className }: { status: OrderStatus; size?: "sm" | "md"; className?: string }) {
  const t = useTranslations("orders.status");
  return (
    <Badge tone={ORDER_STATUS_TONE[status]} size={size} dot className={className}>
      {t(status)}
    </Badge>
  );
}
