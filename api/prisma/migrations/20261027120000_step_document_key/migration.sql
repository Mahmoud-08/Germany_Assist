-- Stable keys so the content importer can tell an edited item from a new one.
-- Both tables are empty before GM-17 (the seed never created steps or documents).

-- AlterTable
ALTER TABLE "document" ADD COLUMN     "key" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "step" ADD COLUMN     "key" TEXT NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "document_key_key" ON "document"("key");

-- CreateIndex
CREATE UNIQUE INDEX "step_key_key" ON "step"("key");
