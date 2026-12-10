import { Module } from "@nestjs/common";
import { TutorialsController } from "./tutorials.controller.js";
import { TutorialsService } from "./tutorials.service.js";

/** Tutorials: merchant-facing list of published Bangla setup videos. The CMS lives in the admin module. */
@Module({
  controllers: [TutorialsController],
  providers: [TutorialsService],
  exports: [TutorialsService],
})
export class TutorialsModule {}
