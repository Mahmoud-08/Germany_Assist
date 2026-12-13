-- CreateEnum
CREATE TYPE "role" AS ENUM ('user', 'reviewer', 'admin');

-- AlterTable
ALTER TABLE "app_user" ADD COLUMN     "recovery_code_hash" TEXT,
ADD COLUMN     "role" "role" NOT NULL DEFAULT 'user';

-- AlterTable
ALTER TABLE "session" ADD COLUMN     "previous_token_hash" TEXT,
ADD COLUMN     "rotated_at" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "session_previous_token_hash_idx" ON "session"("previous_token_hash");

