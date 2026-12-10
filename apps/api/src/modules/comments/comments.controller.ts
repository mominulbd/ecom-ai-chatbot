import { Controller, Get, HttpCode, Post } from "@nestjs/common";
import { z } from "zod";
import { CommentHideBody, CommentListQuery, CommentParams, CommentPostsQuery, type CommentPostsResponse, CommentPrivateReplyBody, CommentReplyBody, type Comment, type CommentPage, type CommentSuggestResponse } from "@ecom/contracts";
import { ZBody, ZParams, ZQuery } from "../../common/zod.js";
import { CommentsService } from "./comments.service.js";

type Params = z.infer<typeof CommentParams>;

/** /api/v1/comments */
@Controller("comments")
export class CommentsController {
  constructor(private readonly comments: CommentsService) {}

  @Get()
  list(@ZQuery(CommentListQuery) q: CommentListQuery): Promise<CommentPage> {
    return this.comments.list(q);
  }

  /** Declared before the :commentId routes. */
  @Get("posts")
  posts(@ZQuery(CommentPostsQuery) q: CommentPostsQuery): Promise<CommentPostsResponse> {
    return this.comments.posts(q);
  }

  @Post(":commentId/reply")
  @HttpCode(200)
  reply(@ZParams(CommentParams) p: Params, @ZBody(CommentReplyBody) body: CommentReplyBody): Promise<Comment> {
    return this.comments.reply(p.commentId, body.text);
  }

  @Post(":commentId/private-reply")
  @HttpCode(200)
  privateReply(@ZParams(CommentParams) p: Params, @ZBody(CommentPrivateReplyBody) body: CommentPrivateReplyBody): Promise<Comment> {
    return this.comments.privateReply(p.commentId, body.text);
  }

  @Post(":commentId/suggest")
  @HttpCode(200)
  suggest(@ZParams(CommentParams) p: Params): Promise<CommentSuggestResponse> {
    return this.comments.suggest(p.commentId);
  }

  @Post(":commentId/hide")
  @HttpCode(200)
  hide(@ZParams(CommentParams) p: Params, @ZBody(CommentHideBody) body: CommentHideBody): Promise<Comment> {
    return this.comments.setHidden(p.commentId, body.hidden);
  }
}
