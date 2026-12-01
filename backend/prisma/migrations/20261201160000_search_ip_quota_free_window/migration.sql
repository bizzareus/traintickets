-- Free searches now refresh every 24h (lazily, on request).
ALTER TABLE "search_ip_quota" ADD COLUMN "window_started_at" TIMESTAMP(3);

-- Existing counters start their 24h window at their last use.
UPDATE "search_ip_quota" SET "window_started_at" = "updated_at" WHERE "free_used" > 0;
