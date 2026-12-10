import { Module } from "@nestjs/common";
import { KnowledgeController } from "./knowledge.controller.js";
import { KnowledgeEmbedder } from "./knowledge.embedder.js";
import { KnowledgeSearchService } from "./knowledge.search.js";
import { KnowledgeService } from "./knowledge.service.js";
import { KnowledgeStorage } from "./knowledge.storage.js";

/** Knowledge base: Q&A items, PDF documents (S3/R2 + knowledge.embed queue) and debug retrieval. */
@Module({
  controllers: [KnowledgeController],
  providers: [KnowledgeService, KnowledgeSearchService, KnowledgeEmbedder, KnowledgeStorage],
  exports: [KnowledgeSearchService],
})
export class KnowledgeModule {}
