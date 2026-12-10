import { Body, Controller, Delete, Get, HttpCode, Patch, Post, Put } from "@nestjs/common";
import {
  AddPlatformAdminBody,
  AdminAuditQuery,
  AdminChannelHealthQuery,
  AdminChannelParams,
  AdminReasonBody,
  AdminTenantListQuery,
  AiCostQuery,
  DeliveryFailureQuery,
  FlagOverrideParams,
  FlagParams,
  ImpersonationParams,
  PlatformAdminParams,
  ReplayWebhooksBody,
  SetFlagOverrideBody,
  StartImpersonationBody,
  TenantParams,
  TutorialParams,
  UpsertFeatureFlagBody,
  UpsertTutorialBody,
  WebhookFailureQuery,
  type AdminAuditPage,
  type AdminChannelHealthItem,
  type AdminChannelHealthPage,
  type AdminOverview,
  type AdminTenantDetail,
  type AdminTenantPage,
  type AdminTutorial,
  type AdminTutorialsResponse,
  type AiCostReport,
  type DataDeletionPage,
  type DeliveryFailurePage,
  type FeatureFlag,
  type FeatureFlagsResponse,
  type Impersonation,
  type ImpersonationsResponse,
  type OkResponse,
  type PlatformAdmin as PlatformAdminDto,
  type PlatformAdminsResponse,
  type ReplayWebhooksResponse,
  type WebhookFailurePage,
} from "@ecom/contracts";
import { PlatformAdmin, ReqCtx } from "../../common/decorators.js";
import type { RequestContext } from "../../common/request-context.js";
import { ZBody, ZParams, ZQuery, parseOrThrow } from "../../common/zod.js";
import { AdminAiCostService } from "./admin-ai-cost.service.js";
import { AdminFlagsService } from "./admin-flags.service.js";
import { AdminImpersonationService } from "./admin-impersonation.service.js";
import { AdminOpsService } from "./admin-ops.service.js";
import { AdminPlatformService } from "./admin-platform.service.js";
import { AdminTenantsService } from "./admin-tenants.service.js";
import { DeliveryRetryBody, DeliveryRetryParams, type DeliveryRetryResponse } from "@ecom/contracts";

const DataDeletionQuery = WebhookFailureQuery.pick({ cursor: true, limit: true });
const PartialTutorialBody = UpsertTutorialBody.partial();

/**
 * /api/v1/admin/* — platform admin console. Every route requires a platform_admins row (class-level
 * @PlatformAdmin()); sensitive routes narrow the roles to match `platformRoles` in the contracts endpoints map.
 * All cross-tenant reads run under withSystem (RLS bypass) and every write is audited.
 */
@Controller("admin")
@PlatformAdmin()
export class AdminController {
  constructor(
    private readonly tenants: AdminTenantsService,
    private readonly impersonation: AdminImpersonationService,
    private readonly ops: AdminOpsService,
    private readonly aiCost: AdminAiCostService,
    private readonly flags: AdminFlagsService,
    private readonly platform: AdminPlatformService,
  ) {}

  /* --------------------------------- overview --------------------------------- */

  @Get("overview")
  overview(): Promise<AdminOverview> {
    return this.tenants.overview();
  }

  /* ---------------------------------- tenants --------------------------------- */

  @Get("tenants")
  listTenants(@ZQuery(AdminTenantListQuery) q: AdminTenantListQuery): Promise<AdminTenantPage> {
    return this.tenants.list(q);
  }

  @Get("tenants/:workspaceId")
  getTenant(@ZParams(TenantParams) p: { workspaceId: string }, @ReqCtx() ctx: RequestContext): Promise<AdminTenantDetail> {
    return this.tenants.detail(p.workspaceId, ctx);
  }

  @Post("tenants/:workspaceId/suspend")
  @HttpCode(200)
  @PlatformAdmin("super_admin")
  suspend(
    @ZParams(TenantParams) p: { workspaceId: string },
    @ZBody(AdminReasonBody) body: AdminReasonBody,
    @ReqCtx() ctx: RequestContext,
  ): Promise<AdminTenantDetail> {
    return this.tenants.setStatus(p.workspaceId, "suspended", body.reason, ctx);
  }

  @Post("tenants/:workspaceId/reactivate")
  @HttpCode(200)
  @PlatformAdmin("super_admin")
  reactivate(
    @ZParams(TenantParams) p: { workspaceId: string },
    @ZBody(AdminReasonBody) body: AdminReasonBody,
    @ReqCtx() ctx: RequestContext,
  ): Promise<AdminTenantDetail> {
    return this.tenants.setStatus(p.workspaceId, "active", body.reason, ctx);
  }

  /* ------------------------------- impersonation ------------------------------ */

  @Post("tenants/:workspaceId/impersonate")
  @HttpCode(200)
  @PlatformAdmin("super_admin", "support")
  startImpersonation(
    @ZParams(TenantParams) p: { workspaceId: string },
    @ZBody(StartImpersonationBody) body: StartImpersonationBody,
    @ReqCtx() ctx: RequestContext,
  ): Promise<Impersonation> {
    return this.impersonation.start(p.workspaceId, body, ctx);
  }

  @Get("impersonations")
  listImpersonations(): Promise<ImpersonationsResponse> {
    return this.impersonation.list();
  }

  @Post("impersonations/:impersonationId/end")
  @HttpCode(200)
  endImpersonation(@ZParams(ImpersonationParams) p: { impersonationId: string }, @ReqCtx() ctx: RequestContext): Promise<Impersonation> {
    return this.impersonation.end(p.impersonationId, ctx);
  }

  /* ------------------------------ channel health ------------------------------ */

  @Get("channels")
  channelHealth(@ZQuery(AdminChannelHealthQuery) q: AdminChannelHealthQuery): Promise<AdminChannelHealthPage> {
    return this.ops.channelHealth(q);
  }

  @Post("channels/:channelId/resubscribe")
  @HttpCode(200)
  @PlatformAdmin("super_admin", "support", "engineer")
  resubscribe(@ZParams(AdminChannelParams) p: { channelId: string }, @ReqCtx() ctx: RequestContext): Promise<AdminChannelHealthItem> {
    return this.ops.resubscribe(p.channelId, ctx);
  }

  /* ------------------------- webhook + delivery failures ------------------------ */

  @Get("webhook-failures")
  webhookFailures(@ZQuery(WebhookFailureQuery) q: WebhookFailureQuery): Promise<WebhookFailurePage> {
    return this.ops.webhookFailures(q);
  }

  @Post("webhook-failures/replay")
  @HttpCode(200)
  @PlatformAdmin("super_admin", "engineer")
  replay(@ZBody(ReplayWebhooksBody) body: ReplayWebhooksBody, @ReqCtx() ctx: RequestContext): Promise<ReplayWebhooksResponse> {
    return this.ops.replayWebhooks(body, ctx);
  }

  @Get("delivery-failures")
  deliveryFailures(@ZQuery(DeliveryFailureQuery) q: DeliveryFailureQuery): Promise<DeliveryFailurePage> {
    return this.ops.deliveryFailures(q);
  }

  /** endpoints.adminRetryDelivery. Body is optional. */
  @Post("delivery-failures/:messageId/retry")
  @HttpCode(200)
  @PlatformAdmin("super_admin", "support", "engineer")
  retryDelivery(
    @ZParams(DeliveryRetryParams) p: DeliveryRetryParams,
    @Body() rawBody: unknown,
    @ReqCtx() ctx: RequestContext,
  ): Promise<DeliveryRetryResponse> {
    const body = parseOrThrow(DeliveryRetryBody, rawBody ?? undefined, "body");
    return this.ops.retryDelivery(p.messageId, body, ctx);
  }

  /* ---------------------------------- AI cost --------------------------------- */

  @Get("ai-cost")
  aiCostReport(@ZQuery(AiCostQuery) q: AiCostQuery): Promise<AiCostReport> {
    return this.aiCost.report(q);
  }

  /* ------------------------------- feature flags ------------------------------ */

  @Get("feature-flags")
  listFlags(): Promise<FeatureFlagsResponse> {
    return this.flags.list();
  }

  @Put("feature-flags/:key")
  @PlatformAdmin("super_admin", "engineer")
  upsertFlag(@ZParams(FlagParams) p: { key: string }, @ZBody(UpsertFeatureFlagBody) body: UpsertFeatureFlagBody, @ReqCtx() ctx: RequestContext): Promise<FeatureFlag> {
    return this.flags.upsert(p.key, body, ctx);
  }

  @Put("feature-flags/:key/overrides/:workspaceId")
  @PlatformAdmin("super_admin", "engineer")
  setOverride(
    @ZParams(FlagOverrideParams) p: { key: string; workspaceId: string },
    @ZBody(SetFlagOverrideBody) body: SetFlagOverrideBody,
    @ReqCtx() ctx: RequestContext,
  ): Promise<FeatureFlag> {
    return this.flags.setOverride(p.key, p.workspaceId, body, ctx);
  }

  @Delete("feature-flags/:key/overrides/:workspaceId")
  @PlatformAdmin("super_admin", "engineer")
  deleteOverride(@ZParams(FlagOverrideParams) p: { key: string; workspaceId: string }, @ReqCtx() ctx: RequestContext): Promise<FeatureFlag> {
    return this.flags.deleteOverride(p.key, p.workspaceId, ctx);
  }

  /* ----------------------------------- audit ---------------------------------- */

  @Get("audit-logs")
  auditLogs(@ZQuery(AdminAuditQuery) q: AdminAuditQuery): Promise<AdminAuditPage> {
    return this.platform.auditLogs(q);
  }

  /* ------------------------------ platform admins ----------------------------- */

  @Get("admins")
  listAdmins(): Promise<PlatformAdminsResponse> {
    return this.platform.listAdmins();
  }

  @Post("admins")
  @PlatformAdmin("super_admin")
  addAdmin(@ZBody(AddPlatformAdminBody) body: AddPlatformAdminBody, @ReqCtx() ctx: RequestContext): Promise<PlatformAdminDto> {
    return this.platform.addAdmin(body, ctx);
  }

  @Delete("admins/:userId")
  @PlatformAdmin("super_admin")
  removeAdmin(@ZParams(PlatformAdminParams) p: { userId: string }, @ReqCtx() ctx: RequestContext): Promise<OkResponse> {
    return this.platform.removeAdmin(p.userId, ctx);
  }

  /* ------------------------------- tutorials CMS ------------------------------ */

  @Get("tutorials")
  listTutorials(): Promise<AdminTutorialsResponse> {
    return this.platform.listTutorials();
  }

  @Post("tutorials")
  @PlatformAdmin("super_admin", "content_manager")
  createTutorial(@ZBody(UpsertTutorialBody) body: UpsertTutorialBody, @ReqCtx() ctx: RequestContext): Promise<AdminTutorial> {
    return this.platform.createTutorial(body, ctx);
  }

  @Patch("tutorials/:tutorialId")
  @PlatformAdmin("super_admin", "content_manager")
  updateTutorial(
    @ZParams(TutorialParams) p: { tutorialId: string },
    @ZBody(PartialTutorialBody) body: Partial<UpsertTutorialBody>,
    @ReqCtx() ctx: RequestContext,
  ): Promise<AdminTutorial> {
    return this.platform.updateTutorial(p.tutorialId, body, ctx);
  }

  @Delete("tutorials/:tutorialId")
  @PlatformAdmin("super_admin", "content_manager")
  deleteTutorial(@ZParams(TutorialParams) p: { tutorialId: string }, @ReqCtx() ctx: RequestContext): Promise<OkResponse> {
    return this.platform.deleteTutorial(p.tutorialId, ctx);
  }

  /* ------------------------------ data deletion log ----------------------------- */

  @Get("data-deletion-requests")
  dataDeletion(@ZQuery(DataDeletionQuery) q: { cursor?: string | undefined; limit: number }): Promise<DataDeletionPage> {
    return this.platform.dataDeletionRequests(q);
  }
}
