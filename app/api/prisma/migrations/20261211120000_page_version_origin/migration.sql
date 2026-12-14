-- GM-67: where a page version came from (plain fetch, Chrome, or a manual drop).
-- CreateEnum
CREATE TYPE "PageOrigin" AS ENUM ('fetch', 'browser', 'manual');

-- AlterTable
ALTER TABLE "page_version" ADD COLUMN     "origin" "PageOrigin" NOT NULL DEFAULT 'fetch';

