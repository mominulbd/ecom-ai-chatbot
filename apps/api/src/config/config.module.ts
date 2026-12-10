import { Global, Module } from "@nestjs/common";
import { apiEnvSchema, createKeyRing, createLogger, loadEnv, type ApiEnv, type KeyRing, type Logger } from "@ecom/shared";

/** Injection tokens for core singletons. */
export const API_ENV = Symbol("API_ENV");
export const APP_LOGGER = Symbol("APP_LOGGER");
export const KEY_RING = Symbol("KEY_RING");

let cachedEnv: ApiEnv | undefined;
/** Parsed, validated API environment (loaded once). */
export function getApiEnv(): ApiEnv {
  cachedEnv ??= loadEnv(apiEnvSchema);
  return cachedEnv;
}

let cachedLogger: Logger | undefined;
export function getAppLogger(): Logger {
  if (!cachedLogger) {
    const env = getApiEnv();
    cachedLogger = createLogger({ service: "api", level: env.LOG_LEVEL, pretty: env.LOG_PRETTY, version: env.APP_VERSION });
  }
  return cachedLogger;
}

/**
 * Global config module.
 *   constructor(@Inject(API_ENV) private readonly env: ApiEnv) {}
 *   constructor(@Inject(APP_LOGGER) private readonly log: Logger) {}
 *   constructor(@Inject(KEY_RING) private readonly keys: KeyRing) {}  // encryptSecret/decryptSecret
 */
@Global()
@Module({
  providers: [
    { provide: API_ENV, useFactory: getApiEnv },
    { provide: APP_LOGGER, useFactory: getAppLogger },
    {
      provide: KEY_RING,
      useFactory: (): KeyRing => {
        const env = getApiEnv();
        return createKeyRing(env.APP_ENCRYPTION_KEY, env.APP_ENCRYPTION_KEY_PREVIOUS);
      },
    },
  ],
  exports: [API_ENV, APP_LOGGER, KEY_RING],
})
export class ConfigModule {}
