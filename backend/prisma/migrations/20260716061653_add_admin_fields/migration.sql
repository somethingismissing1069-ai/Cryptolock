-- AlterTable
ALTER TABLE "users" ADD COLUMN     "role" VARCHAR(20) NOT NULL DEFAULT 'user',
ADD COLUMN     "status" VARCHAR(20) NOT NULL DEFAULT 'active';

-- CreateIndex
CREATE INDEX "users_role_idx" ON "users"("role");
