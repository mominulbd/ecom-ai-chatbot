import { Injectable } from "@nestjs/common";
import type { CreateNoteBody, Note, NotesResponse, UpdateNoteBody } from "@ecom/contracts";
import { and, asc, conversations, eq, isNull, notes, users, type Tx } from "@ecom/db";
import { AppError } from "@ecom/shared";
import { TenantContext } from "../../tenancy/tenant-context.js";
import { writeRealtimeOutbox } from "../../realtime/outbox.js";


const noteColumns = {
  id: notes.id,
  conversationId: notes.conversationId,
  body: notes.body,
  createdAt: notes.createdAt,
  updatedAt: notes.updatedAt,
  authorUserId: notes.authorUserId,
  authorName: users.name,
  authorImage: users.image,
};
type NoteRow = {
  id: string;
  conversationId: string;
  body: string;
  createdAt: Date;
  updatedAt: Date;
  authorUserId: string | null;
  authorName: string | null;
  authorImage: string | null;
};

function toNote(r: NoteRow): Note {
  return {
    id: r.id,
    conversationId: r.conversationId,
    author: r.authorUserId ? { id: r.authorUserId, name: r.authorName ?? "", image: r.authorImage } : null,
    body: r.body,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

/** Internal notes on a conversation (never sent to the customer). Agents edit/delete their own; managers any. */
@Injectable()
export class NotesService {
  constructor(private readonly tenant: TenantContext) {}

  async list(conversationId: string): Promise<NotesResponse> {
    const ws = this.tenant.workspaceId;
    return this.tenant.run(async (tx) => {
      await this.assertConversation(tx, conversationId);
      const rows = await tx
        .select(noteColumns)
        .from(notes)
        .leftJoin(users, eq(users.id, notes.authorUserId))
        .where(and(eq(notes.workspaceId, ws), eq(notes.conversationId, conversationId), isNull(notes.deletedAt)))
        .orderBy(asc(notes.createdAt), asc(notes.id));
      return { items: rows.map(toNote) };
    });
  }

  async create(conversationId: string, body: CreateNoteBody): Promise<Note> {
    const ws = this.tenant.workspaceId;
    const me = this.tenant.userId;
    return this.tenant.run(async (tx) => {
      await this.assertConversation(tx, conversationId);
      const [row] = await tx.insert(notes).values({ workspaceId: ws, conversationId, authorUserId: me, body: body.body }).returning({ id: notes.id });
      const note = (await this.load(tx, row!.id))!;
      await writeRealtimeOutbox(tx, ws, [{ to: "conversation", conversationId, event: { type: "note.created", payload: note } }]);
      return note;
    });
  }

  async update(conversationId: string, noteId: string, body: UpdateNoteBody): Promise<Note> {
    const ws = this.tenant.workspaceId;
    return this.tenant.run(async (tx) => {
      const existing = await this.mustOwnOrManage(tx, conversationId, noteId);
      if (existing.authorUserId !== this.tenant.userId) throw AppError.forbidden("Only the author can edit a note");
      await tx
        .update(notes)
        .set({ body: body.body, updatedAt: new Date() })
        .where(and(eq(notes.workspaceId, ws), eq(notes.id, noteId)));
      const note = (await this.load(tx, noteId))!;
      await writeRealtimeOutbox(tx, ws, [{ to: "conversation", conversationId, event: { type: "note.updated", payload: note } }]);
      return note;
    });
  }

  async remove(conversationId: string, noteId: string): Promise<{ ok: true }> {
    const ws = this.tenant.workspaceId;
    await this.tenant.run(async (tx) => {
      await this.mustOwnOrManage(tx, conversationId, noteId);
      await tx
        .update(notes)
        .set({ deletedAt: new Date() })
        .where(and(eq(notes.workspaceId, ws), eq(notes.id, noteId), isNull(notes.deletedAt)));
      await writeRealtimeOutbox(tx, ws, [{ to: "conversation", conversationId, event: { type: "note.deleted", payload: { noteId } } }]);
    });
    return { ok: true };
  }

  private async load(tx: Tx, noteId: string): Promise<Note | null> {
    const [row] = await tx
      .select(noteColumns)
      .from(notes)
      .leftJoin(users, eq(users.id, notes.authorUserId))
      .where(and(eq(notes.workspaceId, this.tenant.workspaceId), eq(notes.id, noteId)))
      .limit(1);
    return row ? toNote(row) : null;
  }

  private async assertConversation(tx: Tx, conversationId: string): Promise<void> {
    const [conv] = await tx
      .select({ id: conversations.id })
      .from(conversations)
      .where(and(eq(conversations.workspaceId, this.tenant.workspaceId), eq(conversations.id, conversationId)))
      .limit(1);
    if (!conv) throw AppError.notFound("Conversation", conversationId);
  }

  private async mustOwnOrManage(tx: Tx, conversationId: string, noteId: string) {
    const [note] = await tx
      .select({ id: notes.id, authorUserId: notes.authorUserId })
      .from(notes)
      .where(
        and(eq(notes.workspaceId, this.tenant.workspaceId), eq(notes.conversationId, conversationId), eq(notes.id, noteId), isNull(notes.deletedAt)),
      )
      .limit(1)
      .for("update");
    if (!note) throw AppError.notFound("Note", noteId);
    if (note.authorUserId !== this.tenant.userId && !this.tenant.hasRole("owner", "admin")) {
      throw AppError.forbidden("Only the author or an admin can change this note");
    }
    return note;
  }
}
