-- AlterTable
ALTER TABLE "User"
ADD COLUMN "notifyBookingUpdates" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "notifyWorkerUpdates" BOOLEAN NOT NULL DEFAULT true;
