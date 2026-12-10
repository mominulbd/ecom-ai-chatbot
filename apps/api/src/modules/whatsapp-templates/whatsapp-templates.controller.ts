import { Controller, Delete, Get, HttpCode, Post } from "@nestjs/common";
import {
  CreateWhatsAppTemplateBody,
  SyncWhatsAppTemplatesBody,
  WhatsAppTemplateListQuery,
  WhatsAppTemplateParams,
  type OkResponse,
  type SyncWhatsAppTemplatesResponse,
  type WhatsAppTemplate,
  type WhatsAppTemplatesResponse,
} from "@ecom/contracts";
import { Roles } from "../../common/decorators.js";
import { ZBody, ZParams, ZQuery } from "../../common/zod.js";
import { WhatsAppTemplatesService } from "./whatsapp-templates.service.js";

/**
 * /api/v1/whatsapp/templates (endpoints map: listWhatsAppTemplates, getWhatsAppTemplate, createWhatsAppTemplate,
 * syncWhatsAppTemplates, deleteWhatsAppTemplate). Any member may list (agents pick templates to send);
 * owners/admins manage. Sending lives in the inbox module (sendTemplateMessage).
 */
@Controller("whatsapp/templates")
export class WhatsAppTemplatesController {
  constructor(private readonly templates: WhatsAppTemplatesService) {}

  @Get()
  list(@ZQuery(WhatsAppTemplateListQuery) q: WhatsAppTemplateListQuery): Promise<WhatsAppTemplatesResponse> {
    return this.templates.list(q);
  }

  @Post()
  @Roles("owner", "admin")
  create(@ZBody(CreateWhatsAppTemplateBody) body: CreateWhatsAppTemplateBody): Promise<WhatsAppTemplate> {
    return this.templates.create(body);
  }

  @Post("sync")
  @HttpCode(200)
  @Roles("owner", "admin")
  sync(@ZBody(SyncWhatsAppTemplatesBody) body: SyncWhatsAppTemplatesBody): Promise<SyncWhatsAppTemplatesResponse> {
    return this.templates.sync(body);
  }

  @Get(":templateId")
  get(@ZParams(WhatsAppTemplateParams) p: WhatsAppTemplateParams): Promise<WhatsAppTemplate> {
    return this.templates.get(p.templateId);
  }

  @Delete(":templateId")
  @Roles("owner", "admin")
  remove(@ZParams(WhatsAppTemplateParams) p: WhatsAppTemplateParams): Promise<OkResponse> {
    return this.templates.remove(p.templateId);
  }
}
