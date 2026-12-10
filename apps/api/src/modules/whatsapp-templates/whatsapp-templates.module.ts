import { Module } from "@nestjs/common";
import { CatalogModule } from "../catalog/catalog.module.js";
import { ChannelsModule } from "../channels/channels.module.js";
import { WhatsAppTemplatesController } from "./whatsapp-templates.controller.js";
import { WhatsAppTemplatesService } from "./whatsapp-templates.service.js";

/** WhatsApp message templates (create / sync / delete). Uses the Meta client from ChannelsModule and storage from CatalogModule. */
@Module({
  imports: [ChannelsModule, CatalogModule],
  controllers: [WhatsAppTemplatesController],
  providers: [WhatsAppTemplatesService],
})
export class WhatsAppTemplatesModule {}
