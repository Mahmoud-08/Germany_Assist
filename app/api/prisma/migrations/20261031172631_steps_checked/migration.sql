-- AlterTable
ALTER TABLE "program" ADD COLUMN     "steps_checked_at" TIMESTAMP(3),
ADD COLUMN     "steps_sources" TEXT[] DEFAULT ARRAY[]::TEXT[];
