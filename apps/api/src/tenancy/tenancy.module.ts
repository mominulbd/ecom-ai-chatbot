import { Global, Module } from "@nestjs/common";
import { TenantContext } from "./tenant-context.js";

/** Global: inject TenantContext in any service. */
@Global()
@Module({
  providers: [TenantContext],
  exports: [TenantContext],
})
export class TenancyModule {}
