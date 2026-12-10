import { Controller, HttpCode, Post } from "@nestjs/common";
import { CreateUploadBody, MediaParams, type CreateUploadResponse, type MediaAsset } from "@ecom/contracts";
import { ZBody, ZParams } from "../../common/zod.js";
import { MediaService } from "./media.service.js";

/**
 * Direct browser -> S3/R2 uploads (product images, attachments, knowledge PDFs, logos).
 * Endpoints: createUpload, completeUpload (contracts `endpoints`).
 */
@Controller("media")
export class MediaController {
  constructor(private readonly media: MediaService) {}

  @Post("uploads")
  @HttpCode(200)
  createUpload(@ZBody(CreateUploadBody) body: CreateUploadBody): Promise<CreateUploadResponse> {
    return this.media.createUpload(body);
  }

  @Post(":mediaId/complete")
  @HttpCode(200)
  complete(@ZParams(MediaParams) params: { mediaId: string }): Promise<MediaAsset> {
    return this.media.completeUpload(params.mediaId);
  }
}
