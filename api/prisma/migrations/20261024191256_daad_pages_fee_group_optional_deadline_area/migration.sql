-- AlterEnum
ALTER TYPE "UniversityType" ADD VALUE 'research_institute';

-- AlterTable
ALTER TABLE "deadline" ALTER COLUMN "closes_month" DROP NOT NULL,
ALTER COLUMN "closes_day" DROP NOT NULL;

-- AlterTable
ALTER TABLE "fee" ADD COLUMN     "applicant_group" "ApplicantGroup" NOT NULL DEFAULT 'all',
ADD COLUMN     "is_approximate" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "program" ADD COLUMN     "area_of_study" TEXT;
