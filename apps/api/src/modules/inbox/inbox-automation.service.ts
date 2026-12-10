import { Inject, Injectable } from "@nestjs/common";
import { withWorkspace, type Database, type Tx } from "@ecom/db";
import { DB } from "../../db/db.module.js";
import { applyEchoAutoPause, type EchoAutoPauseInput, type EchoAutoPauseResult } from "./lib/echo-pause.js";

/**
 * Non-request inbox automation (no TenantContext): the tenant comes from the input, as in workers.
 * The worker can call the framework-free `applyEchoAutoPause(tx, input)` from ./lib/echo-pause.ts directly
 * inside its own withWorkspace transaction; this service wraps it for code running in the API process.
 */
@Injectable()
export class InboxAutomationService {
  constructor(@Inject(DB) private readonly db: Database) {}

  /** Pauses the AI on a conversation after an echo from Meta Business Suite / WA Business app. */
  echoAutoPause(input: EchoAutoPauseInput, tx?: Tx): Promise<EchoAutoPauseResult> {
    if (tx) return applyEchoAutoPause(tx, input);
    return withWorkspace(this.db, input.workspaceId, (t) => applyEchoAutoPause(t, input));
  }
}
