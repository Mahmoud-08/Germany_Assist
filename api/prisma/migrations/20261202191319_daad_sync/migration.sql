-- CreateEnum
CREATE TYPE "DaadRunKind" AS ENUM ('list', 'pages');

-- CreateEnum
CREATE TYPE "DaadRunStatus" AS ENUM ('accepted', 'refused', 'failed', 'dry_run');

-- CreateEnum
CREATE TYPE "DaadChangeKind" AS ENUM ('new', 'removed', 'returned', 'changed');

-- CreateEnum
CREATE TYPE "DaadChangeStatus" AS ENUM ('applied', 'pending', 'dismissed');

-- AlterTable
ALTER TABLE "program" ADD COLUMN     "delisted_at" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "daad_sync_run" (
    "id" UUID NOT NULL,
    "kind" "DaadRunKind" NOT NULL,
    "status" "DaadRunStatus" NOT NULL,
    "started_at" TIMESTAMP(3) NOT NULL,
    "finished_at" TIMESTAMP(3),
    "counts" JSONB NOT NULL DEFAULT '{}',
    "refusals" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "snapshot_dir" TEXT NOT NULL,

    CONSTRAINT "daad_sync_run_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "daad_change" (
    "id" UUID NOT NULL,
    "run_id" UUID NOT NULL,
    "daad_ref" TEXT NOT NULL,
    "program_id" UUID,
    "kind" "DaadChangeKind" NOT NULL,
    "status" "DaadChangeStatus" NOT NULL,
    "changes" JSONB NOT NULL DEFAULT '[]',
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_at" TIMESTAMP(3),

    CONSTRAINT "daad_change_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "daad_sync_run_kind_status_started_at_idx" ON "daad_sync_run"("kind", "status", "started_at");

-- CreateIndex
CREATE INDEX "daad_change_status_idx" ON "daad_change"("status");

-- CreateIndex
CREATE INDEX "daad_change_daad_ref_idx" ON "daad_change"("daad_ref");

-- AddForeignKey
ALTER TABLE "daad_change" ADD CONSTRAINT "daad_change_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "daad_sync_run"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "daad_change" ADD CONSTRAINT "daad_change_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "program"("id") ON DELETE SET NULL ON UPDATE CASCADE;
