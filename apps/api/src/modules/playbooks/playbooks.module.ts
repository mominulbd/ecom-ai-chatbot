import { Module } from "@nestjs/common";
import { PlaybooksController } from "./playbooks.controller.js";
import { PlaybooksService } from "./playbooks.service.js";

/** Playbooks: welcome message and comment -> public reply + private DM (executed by the worker's playbook.run). */
@Module({
  controllers: [PlaybooksController],
  providers: [PlaybooksService],
})
export class PlaybooksModule {}
