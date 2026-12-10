import type { Provider } from "@nestjs/common";
import { createMetaChannels, isMetaApiError, metaConfigFromEnv, type MetaChannels } from "@ecom/channels";
import { AppError, type ApiEnv } from "@ecom/shared";
import { API_ENV, APP_LOGGER } from "../../config/config.module.js";
import type { Logger } from "@ecom/shared";

/** Injection token for the Meta Graph client + adapters (`@Inject(META_CHANNELS) meta: MetaChannels`). */
export const META_CHANNELS = Symbol("META_CHANNELS");

export const metaChannelsProvider: Provider = {
  provide: META_CHANNELS,
  inject: [API_ENV, APP_LOGGER],
  useFactory: (env: ApiEnv, log: Logger): MetaChannels =>
    createMetaChannels({
      ...metaConfigFromEnv(env),
      timeoutMs: 15_000,
      onUsage: (usage, ctx) => {
        if (usage.percent >= 80) log.warn({ usage, path: ctx.path }, "meta api usage high");
      },
    }),
};

/** Converts Meta errors into the API error envelope; rethrows anything else unchanged. */
export function rethrowMeta(err: unknown): never {
  if (isMetaApiError(err)) {
    if (err.kind === "unsupported" || (err.kind === "invalid_request" && /not configured/.test(err.message))) {
      throw new AppError("SERVICE_UNAVAILABLE", err.message, { cause: err });
    }
    throw err.toAppError();
  }
  throw err;
}

/** Runs a Meta call and maps its errors. */
export async function meta<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    rethrowMeta(err);
  }
}
