-- Sorank sends X-Sorank-Article-Revision as a microsecond timestamp,
-- which overflows PostgreSQL INTEGER.
ALTER TABLE "sorank_article" ALTER COLUMN "revision" SET DATA TYPE BIGINT;
