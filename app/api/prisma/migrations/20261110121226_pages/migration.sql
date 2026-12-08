-- CreateEnum
CREATE TYPE "PageStatus" AS ENUM ('queued', 'fetched', 'failed');

-- CreateEnum
CREATE TYPE "FetchFailure" AS ENUM ('temporary', 'blocked', 'robots_disallowed', 'needs_login', 'not_found', 'needs_browser', 'unsupported_type', 'too_large');

-- CreateTable
CREATE TABLE "page" (
    "id" UUID NOT NULL,
    "url" TEXT NOT NULL,
    "host" TEXT NOT NULL,
    "status" "PageStatus" NOT NULL DEFAULT 'queued',
    "failure" "FetchFailure",
    "failure_detail" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_attempt_at" TIMESTAMP(3),
    "last_fetched_at" TIMESTAMP(3),
    "final_url" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "page_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "page_version" (
    "id" UUID NOT NULL,
    "page_id" UUID NOT NULL,
    "content_hash" TEXT NOT NULL,
    "title" TEXT,
    "text" TEXT NOT NULL,
    "links" JSONB NOT NULL DEFAULT '[]',
    "content_type" TEXT NOT NULL,
    "http_status" INTEGER NOT NULL,
    "raw_gzip" BYTEA NOT NULL,
    "fetched_at" TIMESTAMP(3) NOT NULL,
    "last_seen_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "page_version_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "page_url_key" ON "page"("url");

-- CreateIndex
CREATE INDEX "page_host_idx" ON "page"("host");

-- CreateIndex
CREATE INDEX "page_status_idx" ON "page"("status");

-- CreateIndex
CREATE UNIQUE INDEX "page_version_page_id_content_hash_key" ON "page_version"("page_id", "content_hash");

-- AddForeignKey
ALTER TABLE "page_version" ADD CONSTRAINT "page_version_page_id_fkey" FOREIGN KEY ("page_id") REFERENCES "page"("id") ON DELETE CASCADE ON UPDATE CASCADE;
