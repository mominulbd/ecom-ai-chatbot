import { z } from "zod";

/**
 * Server-only: public Meta identifiers the browser needs for the FB JS SDK (WhatsApp Embedded Signup).
 * Read at request time from the web container's env, so no rebuild is needed when they change.
 * App id / configuration id are public by design; the app secret never reaches the web app.
 */
const MetaClientEnv = z.object({
  META_APP_ID: z.string().default(""),
  META_WA_ES_CONFIG_ID: z.string().default(""),
  META_GRAPH_VERSION: z.string().regex(/^v\d+\.\d+$/).default("v24.0"),
});

export interface MetaClientConfig {
  appId: string;
  waConfigId: string;
  graphVersion: string;
}

export function getMetaClientConfig(): MetaClientConfig {
  if (typeof window !== "undefined") throw new Error("getMetaClientConfig() is server-only");
  const raw = Object.fromEntries(
    ["META_APP_ID", "META_WA_ES_CONFIG_ID", "META_GRAPH_VERSION"].map((k) => [k, process.env[k] || undefined]),
  );
  const env = MetaClientEnv.parse(raw);
  return { appId: env.META_APP_ID, waConfigId: env.META_WA_ES_CONFIG_ID, graphVersion: env.META_GRAPH_VERSION };
}
