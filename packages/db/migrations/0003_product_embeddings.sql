ALTER TABLE "products" ADD COLUMN "embedding" vector(1536);--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "embedding_model" text;--> statement-breakpoint
CREATE INDEX "products_embedding_hnsw" ON "products" USING hnsw ("embedding" vector_cosine_ops);