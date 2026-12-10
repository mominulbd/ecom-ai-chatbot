import { Module } from "@nestjs/common";
import { TestLabModule } from "../test-lab/test-lab.module.js";
import { CommentsController } from "./comments.controller.js";
import { CommentsService } from "./comments.service.js";

/** FB Page + Instagram comments: list by post, public reply, private reply (DM opener), hide/unhide. */
@Module({
  imports: [TestLabModule],
  controllers: [CommentsController],
  providers: [CommentsService],
  exports: [CommentsService],
})
export class CommentsModule {}
