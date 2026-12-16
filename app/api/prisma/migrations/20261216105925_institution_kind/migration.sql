-- GM-69: the finer institution group the programs page filters on (TU, TH, UAS...).
-- CreateEnum
CREATE TYPE "InstitutionKind" AS ENUM ('research_university', 'technical_university', 'applied_sciences', 'technische_hochschule', 'dual', 'unknown');

-- AlterTable
ALTER TABLE "university" ADD COLUMN     "kind" "InstitutionKind" NOT NULL DEFAULT 'unknown';
