-- Hand-written: extensions required before the schema migration.
-- pgvector (knowledge_chunks.embedding vector(1536)) and pg_trgm (fuzzy search on names/questions).
-- Requires the pgvector/pgvector:pg17 image (or the extension installed on the server).
CREATE EXTENSION IF NOT EXISTS vector;
--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS pg_trgm;
--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS pgcrypto;
