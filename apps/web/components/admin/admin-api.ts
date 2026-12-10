import type { DeliveryRetryResponse } from "@ecom/contracts";
import { api } from "@/lib/api";

export type { DeliveryRetryResponse };

/** endpoints.adminRetryDelivery through the typed client (platform endpoint: no workspace header). */
export function retryDelivery(messageId: string, confirmUnknown = false): Promise<DeliveryRetryResponse> {
  return api.call("adminRetryDelivery", { params: { messageId }, body: { confirmUnknown } });
}
