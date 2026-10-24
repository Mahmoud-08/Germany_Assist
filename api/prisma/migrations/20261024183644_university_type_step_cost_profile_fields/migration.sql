-- CreateEnum
CREATE TYPE "UniversityType" AS ENUM ('university', 'applied_sciences', 'unknown');

-- CreateEnum
CREATE TYPE "GraduationStatus" AS ENUM ('graduated', 'final_year');

-- AlterTable
ALTER TABLE "step" ADD COLUMN     "cost_currency" TEXT,
ADD COLUMN     "cost_max" DECIMAL(10,2),
ADD COLUMN     "cost_min" DECIMAL(10,2);

-- AlterTable
ALTER TABLE "university" ADD COLUMN     "type" "UniversityType" NOT NULL DEFAULT 'unknown';

-- AlterTable
ALTER TABLE "user_profile" ADD COLUMN     "graduation_date" DATE,
ADD COLUMN     "graduation_status" "GraduationStatus",
ADD COLUMN     "university" TEXT;
