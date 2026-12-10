import { Controller, Get, HttpCode, Post } from "@nestjs/common";
import {
  DataDeletionStatusQuery,
  MetaSignedRequestBody,
  type DataDeletionStatusResponse,
  type MetaDataDeletionResponse,
  type MetaSignedRequestBody as MetaSignedRequestBodyT,
  type OkResponse,
} from "@ecom/contracts";
import { Public, ReqCtx } from "../../common/decorators.js";
import { ZBody, ZQuery } from "../../common/zod.js";
import type { RequestContext } from "../../common/request-context.js";
import { MetaCallbacksService } from "./meta-callbacks.service.js";

/**
 * /api/v1/meta/* — public Meta callbacks. Configure in the Meta App Dashboard:
 *   Data Deletion Request URL: {API_PUBLIC_URL}/api/v1/meta/data-deletion
 *   Deauthorize Callback URL:  {API_PUBLIC_URL}/api/v1/meta/deauthorize
 * Bodies are application/x-www-form-urlencoded (`signed_request=...`).
 */
@Controller("meta")
@Public()
export class MetaCallbacksController {
  constructor(private readonly callbacks: MetaCallbacksService) {}

  @Post("data-deletion")
  @HttpCode(200)
  dataDeletion(@ZBody(MetaSignedRequestBody) body: MetaSignedRequestBodyT, @ReqCtx() ctx: RequestContext): Promise<MetaDataDeletionResponse> {
    return this.callbacks.dataDeletion(body.signed_request, ctx);
  }

  @Post("deauthorize")
  @HttpCode(200)
  deauthorize(@ZBody(MetaSignedRequestBody) body: MetaSignedRequestBodyT, @ReqCtx() ctx: RequestContext): Promise<OkResponse> {
    return this.callbacks.deauthorize(body.signed_request, ctx);
  }

  @Get("data-deletion/status")
  status(@ZQuery(DataDeletionStatusQuery) q: { code: string }): Promise<DataDeletionStatusResponse> {
    return this.callbacks.status(q.code);
  }
}
