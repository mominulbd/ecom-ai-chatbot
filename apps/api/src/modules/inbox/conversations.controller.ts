import { Controller, Delete, Get, HttpCode, Patch, Post, Put } from "@nestjs/common";
import { z } from "zod";
import {
  AssignBody,
  ConversationListQuery,
  ConversationParams,
  CreateNoteBody,
  GivebackBody,
  MessageListQuery,
  MessageParams,
  NoteParams,
  SendMessageBody,
  SendTemplateMessageBody,
  SetConversationTagsBody,
  TakeoverBody,
  UpdateConversationStatusBody,
  type ConversationCounts,
  type ConversationDetail,
  type ConversationPage,
  type Message,
  type MessagePage,
  type Note,
  type NotesResponse,
  type OkResponse,
} from "@ecom/contracts";
import { ZBody, ZParams, ZQuery } from "../../common/zod.js";
import { ConversationsService } from "./conversations.service.js";
import { MessagesService } from "./messages.service.js";
import { UpdateNoteBody } from "@ecom/contracts";
import { NotesService } from "./notes.service.js";

type ConvParams = z.infer<typeof ConversationParams>;

/** /api/v1/conversations — unified inbox (contracts `endpoints`: listConversations … deleteNote). */
@Controller("conversations")
export class ConversationsController {
  constructor(
    private readonly conversations: ConversationsService,
    private readonly messages: MessagesService,
    private readonly notes: NotesService,
  ) {}

  @Get()
  list(@ZQuery(ConversationListQuery) q: ConversationListQuery): Promise<ConversationPage> {
    return this.conversations.list(q);
  }

  @Get("counts")
  counts(): Promise<ConversationCounts> {
    return this.conversations.counts();
  }

  @Get(":conversationId")
  get(@ZParams(ConversationParams) p: ConvParams): Promise<ConversationDetail> {
    return this.conversations.get(p.conversationId);
  }

  /* -------------------------------- messages ------------------------------- */

  @Get(":conversationId/messages")
  listMessages(@ZParams(ConversationParams) p: ConvParams, @ZQuery(MessageListQuery) q: MessageListQuery): Promise<MessagePage> {
    return this.messages.list(p.conversationId, q);
  }

  @Post(":conversationId/messages")
  send(@ZParams(ConversationParams) p: ConvParams, @ZBody(SendMessageBody) body: SendMessageBody): Promise<Message> {
    return this.messages.send(p.conversationId, body);
  }

  /** endpoints.sendTemplateMessage — WhatsApp approved template (works outside the 24 h window). */
  @Post(":conversationId/template-messages")
  sendTemplate(@ZParams(ConversationParams) p: ConvParams, @ZBody(SendTemplateMessageBody) body: SendTemplateMessageBody): Promise<Message> {
    return this.messages.sendTemplate(p.conversationId, body);
  }

  @Post(":conversationId/messages/:messageId/retry")
  @HttpCode(200)
  retry(@ZParams(MessageParams) p: z.infer<typeof MessageParams>): Promise<Message> {
    return this.messages.retry(p.conversationId, p.messageId);
  }

  /* -------------------------------- actions -------------------------------- */

  @Post(":conversationId/read")
  @HttpCode(200)
  markRead(@ZParams(ConversationParams) p: ConvParams): Promise<OkResponse> {
    return this.conversations.markRead(p.conversationId);
  }

  @Post(":conversationId/takeover")
  @HttpCode(200)
  takeover(@ZParams(ConversationParams) p: ConvParams, @ZBody(TakeoverBody) body: TakeoverBody): Promise<ConversationDetail> {
    return this.conversations.takeover(p.conversationId, body);
  }

  @Post(":conversationId/giveback")
  @HttpCode(200)
  giveback(@ZParams(ConversationParams) p: ConvParams, @ZBody(GivebackBody) body: GivebackBody): Promise<ConversationDetail> {
    return this.conversations.giveback(p.conversationId, body);
  }

  @Post(":conversationId/assign")
  @HttpCode(200)
  assign(@ZParams(ConversationParams) p: ConvParams, @ZBody(AssignBody) body: AssignBody): Promise<ConversationDetail> {
    return this.conversations.assign(p.conversationId, body);
  }

  @Patch(":conversationId/status")
  updateStatus(
    @ZParams(ConversationParams) p: ConvParams,
    @ZBody(UpdateConversationStatusBody) body: UpdateConversationStatusBody,
  ): Promise<ConversationDetail> {
    return this.conversations.updateStatus(p.conversationId, body.status);
  }

  @Put(":conversationId/tags")
  setTags(@ZParams(ConversationParams) p: ConvParams, @ZBody(SetConversationTagsBody) body: SetConversationTagsBody): Promise<ConversationDetail> {
    return this.conversations.setTags(p.conversationId, body);
  }

  /* ---------------------------------- notes -------------------------------- */

  @Get(":conversationId/notes")
  listNotes(@ZParams(ConversationParams) p: ConvParams): Promise<NotesResponse> {
    return this.notes.list(p.conversationId);
  }

  @Post(":conversationId/notes")
  createNote(@ZParams(ConversationParams) p: ConvParams, @ZBody(CreateNoteBody) body: CreateNoteBody): Promise<Note> {
    return this.notes.create(p.conversationId, body);
  }

  /** endpoints.updateNote */
  @Patch(":conversationId/notes/:noteId")
  updateNote(@ZParams(NoteParams) p: z.infer<typeof NoteParams>, @ZBody(UpdateNoteBody) body: UpdateNoteBody): Promise<Note> {
    return this.notes.update(p.conversationId, p.noteId, body);
  }

  @Delete(":conversationId/notes/:noteId")
  deleteNote(@ZParams(NoteParams) p: z.infer<typeof NoteParams>): Promise<OkResponse> {
    return this.notes.remove(p.conversationId, p.noteId);
  }
}
