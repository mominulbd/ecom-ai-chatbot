import { Module } from "@nestjs/common";
import { aiEngineProvider } from "./ai-engine.provider.js";
import { TestLabController } from "./test-lab.controller.js";
import { TestLabService } from "./test-lab.service.js";

/** Test Lab: sandbox chat that runs the real AI agent turn without sending to Meta. */
@Module({
  controllers: [TestLabController],
  providers: [aiEngineProvider, TestLabService],
  exports: [aiEngineProvider],
})
export class TestLabModule {}
