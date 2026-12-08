-- CreateEnum
CREATE TYPE "ExtractionStatus" AS ENUM ('succeeded', 'failed');

-- CreateEnum
CREATE TYPE "ExtractedTopic" AS ENUM ('english', 'german', 'grade', 'gre', 'degree_field', 'ects', 'application_route', 'document');

-- CreateTable
CREATE TABLE "extraction" (
    "id" UUID NOT NULL,
    "program_id" UUID NOT NULL,
    "status" "ExtractionStatus" NOT NULL,
    "input_hash" TEXT NOT NULL,
    "prompt_version" INTEGER NOT NULL,
    "model" TEXT NOT NULL,
    "page_version_ids" UUID[],
    "pages_skipped" JSONB NOT NULL DEFAULT '[]',
    "input_tokens" INTEGER NOT NULL DEFAULT 0,
    "output_tokens" INTEGER NOT NULL DEFAULT 0,
    "cache_read_tokens" INTEGER NOT NULL DEFAULT 0,
    "cost_usd" DECIMAL(10,4) NOT NULL DEFAULT 0,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "facts_dropped" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMP(3),

    CONSTRAINT "extraction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "extracted_fact" (
    "id" UUID NOT NULL,
    "extraction_id" UUID NOT NULL,
    "program_id" UUID NOT NULL,
    "topic" "ExtractedTopic" NOT NULL,
    "status" "YesNoUnknown" NOT NULL,
    "value" JSONB,
    "quote" TEXT NOT NULL,
    "page_version_id" UUID NOT NULL,
    "pdf_page" INTEGER,
    "note" TEXT,

    CONSTRAINT "extracted_fact_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "extraction_program_id_input_hash_key" ON "extraction"("program_id", "input_hash");

-- CreateIndex
CREATE INDEX "extracted_fact_program_id_topic_idx" ON "extracted_fact"("program_id", "topic");

-- CreateIndex
CREATE INDEX "extracted_fact_extraction_id_idx" ON "extracted_fact"("extraction_id");

-- AddForeignKey
ALTER TABLE "extraction" ADD CONSTRAINT "extraction_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "program"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "extracted_fact" ADD CONSTRAINT "extracted_fact_extraction_id_fkey" FOREIGN KEY ("extraction_id") REFERENCES "extraction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "extracted_fact" ADD CONSTRAINT "extracted_fact_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "program"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "extracted_fact" ADD CONSTRAINT "extracted_fact_page_version_id_fkey" FOREIGN KEY ("page_version_id") REFERENCES "page_version"("id") ON DELETE CASCADE ON UPDATE CASCADE;
