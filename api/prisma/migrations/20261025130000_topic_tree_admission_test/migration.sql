-- AlterEnum
ALTER TYPE "RequirementType" ADD VALUE 'admission_test';

-- AlterTable
ALTER TABLE "program" ADD COLUMN     "category" TEXT,
ADD COLUMN     "specialties" TEXT[];

-- CreateIndex
CREATE INDEX "program_category_idx" ON "program"("category");

