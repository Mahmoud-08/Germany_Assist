-- CreateEnum
CREATE TYPE "YesNoUnknown" AS ENUM ('yes', 'no', 'unknown');

-- CreateEnum
CREATE TYPE "Intake" AS ENUM ('winter', 'summer');

-- CreateEnum
CREATE TYPE "ApplicantGroup" AS ENUM ('eu', 'non_eu', 'all');

-- CreateEnum
CREATE TYPE "ApplicationRoute" AS ENUM ('uni_assist', 'direct', 'unknown');

-- CreateEnum
CREATE TYPE "FeeKind" AS ENUM ('tuition', 'semester_contribution', 'application_fee', 'other');

-- CreateEnum
CREATE TYPE "FeePer" AS ENUM ('semester', 'year', 'once');

-- CreateEnum
CREATE TYPE "RequirementType" AS ENUM ('english_level', 'german_level', 'academic_background', 'gpa', 'gre', 'other');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('open', 'resolved', 'rejected');

-- CreateTable
CREATE TABLE "fee" (
    "id" UUID NOT NULL,
    "program_id" UUID NOT NULL,
    "kind" "FeeKind" NOT NULL,
    "amount" DECIMAL(10,2),
    "currency" TEXT,
    "per" "FeePer",
    "valid_for" TEXT,
    "status" "YesNoUnknown" NOT NULL DEFAULT 'unknown',
    "source_id" UUID NOT NULL,
    "last_verified_at" TIMESTAMP(3),

    CONSTRAINT "fee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "requirement" (
    "id" UUID NOT NULL,
    "program_id" UUID NOT NULL,
    "type" "RequirementType" NOT NULL,
    "value" JSONB,
    "status" "YesNoUnknown" NOT NULL DEFAULT 'unknown',
    "is_checkable" BOOLEAN NOT NULL DEFAULT false,
    "source_id" UUID NOT NULL,
    "last_verified_at" TIMESTAMP(3),

    CONSTRAINT "requirement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deadline" (
    "id" UUID NOT NULL,
    "program_id" UUID NOT NULL,
    "intake" "Intake" NOT NULL,
    "applicant_group" "ApplicantGroup" NOT NULL,
    "opens_month" INTEGER,
    "opens_day" INTEGER,
    "closes_month" INTEGER NOT NULL,
    "closes_day" INTEGER NOT NULL,
    "application_route" "ApplicationRoute" NOT NULL DEFAULT 'unknown',
    "application_url" TEXT,
    "source_id" UUID NOT NULL,

    CONSTRAINT "deadline_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "needs_translation" "YesNoUnknown" NOT NULL DEFAULT 'unknown',
    "needs_attestation" "YesNoUnknown" NOT NULL DEFAULT 'unknown',
    "notes" TEXT,
    "source_id" UUID NOT NULL,

    CONSTRAINT "document_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "step" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "details" JSONB,
    "estimated_days" INTEGER,
    "phase_order" INTEGER NOT NULL,
    "source_id" UUID NOT NULL,
    "last_verified_at" TIMESTAMP(3),

    CONSTRAINT "step_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "program_document" (
    "program_id" UUID NOT NULL,
    "document_id" UUID NOT NULL,

    CONSTRAINT "program_document_pkey" PRIMARY KEY ("program_id","document_id")
);

-- CreateTable
CREATE TABLE "document_step" (
    "document_id" UUID NOT NULL,
    "step_id" UUID NOT NULL,

    CONSTRAINT "document_step_pkey" PRIMARY KEY ("document_id","step_id")
);

-- CreateTable
CREATE TABLE "step_dependency" (
    "step_id" UUID NOT NULL,
    "depends_on_step_id" UUID NOT NULL,

    CONSTRAINT "step_dependency_pkey" PRIMARY KEY ("step_id","depends_on_step_id")
);

-- CreateTable
CREATE TABLE "user_profile" (
    "id" UUID NOT NULL,
    "degree" TEXT,
    "field" TEXT,
    "grading_system" TEXT,
    "gpa" DECIMAL(4,2),
    "certificates" JSONB,
    "gre_status" "YesNoUnknown" NOT NULL DEFAULT 'unknown',
    "target_intake" "Intake",
    "preferences" JSONB,

    CONSTRAINT "user_profile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shortlist" (
    "profile_id" UUID NOT NULL,
    "program_id" UUID NOT NULL,

    CONSTRAINT "shortlist_pkey" PRIMARY KEY ("profile_id","program_id")
);

-- CreateTable
CREATE TABLE "progress" (
    "profile_id" UUID NOT NULL,
    "step_id" UUID NOT NULL,
    "completed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "progress_pkey" PRIMARY KEY ("profile_id","step_id")
);

-- CreateTable
CREATE TABLE "report" (
    "id" UUID NOT NULL,
    "profile_id" UUID NOT NULL,
    "target_type" TEXT NOT NULL,
    "target_id" UUID NOT NULL,
    "message" TEXT NOT NULL,
    "status" "ReportStatus" NOT NULL DEFAULT 'open',

    CONSTRAINT "report_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "fee_program_id_idx" ON "fee"("program_id");

-- CreateIndex
CREATE INDEX "fee_source_id_idx" ON "fee"("source_id");

-- CreateIndex
CREATE INDEX "requirement_program_id_idx" ON "requirement"("program_id");

-- CreateIndex
CREATE INDEX "requirement_source_id_idx" ON "requirement"("source_id");

-- CreateIndex
CREATE INDEX "deadline_program_id_idx" ON "deadline"("program_id");

-- CreateIndex
CREATE INDEX "deadline_source_id_idx" ON "deadline"("source_id");

-- CreateIndex
CREATE INDEX "document_source_id_idx" ON "document"("source_id");

-- CreateIndex
CREATE INDEX "step_source_id_idx" ON "step"("source_id");

-- CreateIndex
CREATE INDEX "program_document_document_id_idx" ON "program_document"("document_id");

-- CreateIndex
CREATE INDEX "document_step_step_id_idx" ON "document_step"("step_id");

-- CreateIndex
CREATE INDEX "step_dependency_depends_on_step_id_idx" ON "step_dependency"("depends_on_step_id");

-- CreateIndex
CREATE INDEX "shortlist_program_id_idx" ON "shortlist"("program_id");

-- CreateIndex
CREATE INDEX "progress_step_id_idx" ON "progress"("step_id");

-- CreateIndex
CREATE INDEX "report_profile_id_idx" ON "report"("profile_id");

-- AddForeignKey
ALTER TABLE "fee" ADD CONSTRAINT "fee_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "program"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee" ADD CONSTRAINT "fee_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "source"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requirement" ADD CONSTRAINT "requirement_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "program"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requirement" ADD CONSTRAINT "requirement_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "source"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deadline" ADD CONSTRAINT "deadline_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "program"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deadline" ADD CONSTRAINT "deadline_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "source"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document" ADD CONSTRAINT "document_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "source"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "step" ADD CONSTRAINT "step_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "source"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "program_document" ADD CONSTRAINT "program_document_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "program"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "program_document" ADD CONSTRAINT "program_document_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "document"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_step" ADD CONSTRAINT "document_step_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "document"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_step" ADD CONSTRAINT "document_step_step_id_fkey" FOREIGN KEY ("step_id") REFERENCES "step"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "step_dependency" ADD CONSTRAINT "step_dependency_step_id_fkey" FOREIGN KEY ("step_id") REFERENCES "step"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "step_dependency" ADD CONSTRAINT "step_dependency_depends_on_step_id_fkey" FOREIGN KEY ("depends_on_step_id") REFERENCES "step"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shortlist" ADD CONSTRAINT "shortlist_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "user_profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shortlist" ADD CONSTRAINT "shortlist_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "program"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "progress" ADD CONSTRAINT "progress_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "user_profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "progress" ADD CONSTRAINT "progress_step_id_fkey" FOREIGN KEY ("step_id") REFERENCES "step"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report" ADD CONSTRAINT "report_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "user_profile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
