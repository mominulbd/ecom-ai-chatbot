import { Controller, Delete, Get, Patch, Post } from "@nestjs/common";
import { z } from "zod";
import { CreateTagBody, TagParams, UpdateTagBody, type OkResponse, type Tag, type TagsResponse } from "@ecom/contracts";
import { Roles } from "../../common/decorators.js";
import { ZBody, ZParams } from "../../common/zod.js";
import { TagsService } from "./tags.service.js";

/** /api/v1/tags */
@Controller("tags")
export class TagsController {
  constructor(private readonly tags: TagsService) {}

  @Get()
  list(): Promise<TagsResponse> {
    return this.tags.list();
  }

  @Post()
  create(@ZBody(CreateTagBody) body: CreateTagBody): Promise<Tag> {
    return this.tags.create(body);
  }

  @Patch(":tagId")
  @Roles("owner", "admin")
  update(@ZParams(TagParams) p: z.infer<typeof TagParams>, @ZBody(UpdateTagBody) body: UpdateTagBody): Promise<Tag> {
    return this.tags.update(p.tagId, body);
  }

  @Delete(":tagId")
  @Roles("owner", "admin")
  remove(@ZParams(TagParams) p: z.infer<typeof TagParams>): Promise<OkResponse> {
    return this.tags.remove(p.tagId);
  }
}
