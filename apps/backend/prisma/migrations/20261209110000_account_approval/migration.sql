-- Add account approval state for self-service registrations.
CREATE TYPE "AccountStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

ALTER TABLE "User"
ADD COLUMN "accountStatus" "AccountStatus" NOT NULL DEFAULT 'APPROVED',
ADD COLUMN "approvedByAdminId" TEXT;
