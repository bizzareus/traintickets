-- Sorank webhook publishing: articles, idempotency, page overrides, settings.

CREATE TABLE "sorank_article" (
    "id" TEXT NOT NULL,
    "sorank_article_id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "h1" TEXT NOT NULL,
    "meta_description" TEXT NOT NULL,
    "content_html" TEXT NOT NULL,
    "featured_image_url" TEXT,
    "featured_image_alt" TEXT,
    "language" TEXT NOT NULL,
    "business_name" TEXT NOT NULL,
    "published_at" TIMESTAMP(3) NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "last_operation_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sorank_article_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "sorank_article_sorank_article_id_key" ON "sorank_article"("sorank_article_id");
CREATE UNIQUE INDEX "sorank_article_slug_key" ON "sorank_article"("slug");
CREATE INDEX "sorank_article_published_at_idx" ON "sorank_article"("published_at");

CREATE TABLE "sorank_idempotency" (
    "key" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "http_status" INTEGER,
    "response_body" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sorank_idempotency_pkey" PRIMARY KEY ("key")
);

CREATE TABLE "sorank_page_override" (
    "id" TEXT NOT NULL,
    "page_key" TEXT NOT NULL,
    "page_url" TEXT NOT NULL,
    "slug" TEXT,
    "overrides" JSONB NOT NULL,
    "previous_values" JSONB NOT NULL,
    "history" JSONB NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sorank_page_override_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "sorank_page_override_page_key_key" ON "sorank_page_override"("page_key");
CREATE INDEX "sorank_page_override_slug_idx" ON "sorank_page_override"("slug");

CREATE TABLE "sorank_setting" (
    "id" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sorank_setting_pkey" PRIMARY KEY ("id")
);
