-- CreateEnum
CREATE TYPE "VerificationStatus" AS ENUM ('unverified', 'verified');

-- CreateTable
CREATE TABLE "source" (
    "id" UUID NOT NULL,
    "url" TEXT NOT NULL,
    "quote" TEXT NOT NULL,
    "fetched_at" TIMESTAMP(3) NOT NULL,
    "content_hash" TEXT NOT NULL,

    CONSTRAINT "source_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "university" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "city" TEXT,
    "website" TEXT,

    CONSTRAINT "university_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "program" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "source_id" UUID NOT NULL,
    "daad_ref" TEXT,
    "edition" TEXT,
    "name" TEXT NOT NULL,
    "degree_type" TEXT NOT NULL,
    "subject_group" TEXT,
    "subjects" TEXT[],
    "teaching_languages" TEXT[],
    "study_modes" TEXT[],
    "start_terms" TEXT[],
    "duration_semesters" INTEGER,
    "official_url" TEXT,
    "verification_status" "VerificationStatus" NOT NULL DEFAULT 'unverified',
    "extra" JSONB,

    CONSTRAINT "program_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "program_university_id_idx" ON "program"("university_id");

-- CreateIndex
CREATE INDEX "program_source_id_idx" ON "program"("source_id");

-- AddForeignKey
ALTER TABLE "program" ADD CONSTRAINT "program_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "university"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "program" ADD CONSTRAINT "program_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "source"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
