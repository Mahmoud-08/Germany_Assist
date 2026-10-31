-- AlterTable
ALTER TABLE "program" ADD COLUMN     "requirements_checked_at" TIMESTAMP(3),
ADD COLUMN     "requirements_sources" TEXT[] DEFAULT ARRAY[]::TEXT[];
