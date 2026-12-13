-- AlterTable
ALTER TABLE "user_profile" ADD COLUMN     "field_category" TEXT,
ADD COLUMN     "min_pass_grade" DECIMAL(5,2),
ADD COLUMN     "taught_in_english" "YesNoUnknown",
ADD COLUMN     "user_id" UUID,
ALTER COLUMN "gre_status" DROP NOT NULL,
ALTER COLUMN "gre_status" DROP DEFAULT;

-- CreateIndex
CREATE UNIQUE INDEX "user_profile_user_id_key" ON "user_profile"("user_id");

-- AddForeignKey
ALTER TABLE "user_profile" ADD CONSTRAINT "user_profile_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
