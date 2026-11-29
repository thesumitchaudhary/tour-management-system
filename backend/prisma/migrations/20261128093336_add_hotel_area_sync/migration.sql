-- CreateEnum
CREATE TYPE "Hotel_SYNC_STATUS" AS ENUM ('IDLE', 'SYNCING', 'FAILED');

-- CreateTable
CREATE TABLE "HotelAreaSync" (
    "id" UUID NOT NULL,
    "areaId" BIGINT NOT NULL,
    "city" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "country" TEXT NOT NULL DEFAULT 'India',
    "lastSyncedAt" TIMESTAMP(3),
    "lastAttemptAt" TIMESTAMP(3),
    "syncStatus" "Hotel_SYNC_STATUS" NOT NULL DEFAULT 'IDLE',
    "lastSyncError" TEXT,
    "created_At" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_At" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HotelAreaSync_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "HotelAreaSync_areaId_key" ON "HotelAreaSync"("areaId");

-- CreateIndex
CREATE INDEX "HotelAreaSync_city_state_idx" ON "HotelAreaSync"("city", "state");

-- CreateIndex
CREATE INDEX "HotelAreaSync_syncStatus_idx" ON "HotelAreaSync"("syncStatus");
