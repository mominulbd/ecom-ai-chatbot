import type { Provider } from "@nestjs/common";
import { createAiEngine, type AiEngine } from "@ecom/ai";
import type { Database } from "@ecom/db";
import type { ApiEnv, Logger } from "@ecom/shared";
import { API_ENV, APP_LOGGER } from "../../config/config.module.js";
import { DB } from "../../db/db.module.js";

/** Injection token for the process-wide AI engine (provider clients, circuit breaker, price cache). */
export const AI_ENGINE = Symbol("AI_ENGINE");

let engine: AiEngine | undefined;

export const aiEngineProvider: Provider = {
  provide: AI_ENGINE,
  inject: [DB, API_ENV, APP_LOGGER],
  useFactory: (db: Database, env: ApiEnv, log: Logger): AiEngine => {
    engine ??= createAiEngine({ db, config: env, logger: log.child({ component: "ai" }) });
    return engine;
  },
};
