import { Module } from "@nestjs/common";
import { ConversationsController } from "./conversations.controller.js";
import { ConversationsService } from "./conversations.service.js";
import { InboxAutomationService } from "./inbox-automation.service.js";
import { MessagesService } from "./messages.service.js";
import { NotesService } from "./notes.service.js";
import { TagsController } from "./tags.controller.js";
import { TagsService } from "./tags.service.js";

/** Unified inbox: conversations, messages (agent replies), notes, tags, echo auto-pause. */
@Module({
  controllers: [ConversationsController, TagsController],
  providers: [ConversationsService, MessagesService, NotesService, TagsService, InboxAutomationService],
  exports: [ConversationsService, InboxAutomationService],
})
export class InboxModule {}
