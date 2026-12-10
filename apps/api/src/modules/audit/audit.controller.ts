import { Controller, Get } from "@nestjs/common";
import { AuditLogQuery, type AuditLogPage } from "@ecom/contracts";
import { Roles } from "../../common/decorators.js";
import { ZQuery } from "../../common/zod.js";
import { AuditService } from "./audit.service.js";

/** GET /api/v1/audit-logs — workspace activity log (owners and admins). */
@Controller("audit-logs")
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  @Roles("owner", "admin")
  list(@ZQuery(AuditLogQuery) query: AuditLogQuery): Promise<AuditLogPage> {
    return this.audit.list(query);
  }
}
