import { Global, Module } from "@nestjs/common";
import { AuditController } from "./audit.controller.js";
import { AuditService } from "./audit.service.js";

/**
 * Audit log (global): inject `AuditService` in any feature module without importing this module.
 *   await this.audit.record(null, "channel.connected", { type: "channel", id }, { tx, diff });
 */
@Global()
@Module({
  controllers: [AuditController],
  providers: [AuditService],
  exports: [AuditService],
})
export class AuditModule {}
