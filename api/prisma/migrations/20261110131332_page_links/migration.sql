-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "FetchFailure" ADD VALUE 'pdf_no_text';
ALTER TYPE "FetchFailure" ADD VALUE 'pdf_unreadable';

-- AlterTable
ALTER TABLE "page" ADD COLUMN     "depth" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "page_link" (
    "id" UUID NOT NULL,
    "from_page_id" UUID NOT NULL,
    "to_page_id" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "score" INTEGER NOT NULL,

    CONSTRAINT "page_link_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "page_link_to_page_id_idx" ON "page_link"("to_page_id");

-- CreateIndex
CREATE UNIQUE INDEX "page_link_from_page_id_to_page_id_key" ON "page_link"("from_page_id", "to_page_id");

-- AddForeignKey
ALTER TABLE "page_link" ADD CONSTRAINT "page_link_from_page_id_fkey" FOREIGN KEY ("from_page_id") REFERENCES "page"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "page_link" ADD CONSTRAINT "page_link_to_page_id_fkey" FOREIGN KEY ("to_page_id") REFERENCES "page"("id") ON DELETE CASCADE ON UPDATE CASCADE;
