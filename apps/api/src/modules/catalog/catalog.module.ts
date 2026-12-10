import { Module } from "@nestjs/common";
import { CatalogController } from "./catalog.controller.js";
import { CatalogService } from "./catalog.service.js";
import { CsvImportService } from "./csv-import.service.js";
import { MediaController } from "./media.controller.js";
import { MediaService } from "./media.service.js";
import { ProductEmbedder } from "./product-embed.js";
import { StorageService } from "./storage.service.js";

/**
 * Catalog: products, variants, stock, images, CSV import, plus direct-to-storage media uploads (/media).
 * Exports StorageService/MediaService for other modules (knowledge documents, attachments) and CatalogService.
 */
@Module({
  controllers: [CatalogController, MediaController],
  providers: [CatalogService, CsvImportService, MediaService, StorageService, ProductEmbedder],
  exports: [CatalogService, MediaService, StorageService],
})
export class CatalogModule {}
