/*
  Warnings:

  - You are about to drop the column `arrivalAt` on the `Bus` table. All the data in the column will be lost.
  - You are about to drop the column `departureAt` on the `Bus` table. All the data in the column will be lost.
  - You are about to drop the column `from` on the `Bus` table. All the data in the column will be lost.
  - You are about to drop the column `to` on the `Bus` table. All the data in the column will be lost.
  - You are about to drop the column `totalSeats` on the `Bus` table. All the data in the column will be lost.
  - You are about to drop the column `busId` on the `BusBooking` table. All the data in the column will be lost.
  - You are about to drop the column `holdUntil` on the `BusBooking` table. All the data in the column will be lost.
  - You are about to drop the column `seatNumber` on the `BusBooking` table. All the data in the column will be lost.
  - The `status` column on the `BusBooking` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - A unique constraint covering the columns `[bookingCode]` on the table `BusBooking` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `capacity` to the `Bus` table without a default value. This is not possible if the table is not empty.
  - Added the required column `bookingCode` to the `BusBooking` table without a default value. This is not possible if the table is not empty.
  - Added the required column `totalAmount` to the `BusBooking` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tripId` to the `BusBooking` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "BUS_TRIP_STATUS" AS ENUM ('SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');

-- AlterEnum
ALTER TYPE "SEAT_STATUS" ADD VALUE 'AVAILABLE';

-- DropForeignKey
ALTER TABLE "BusBooking" DROP CONSTRAINT "BusBooking_busId_fkey";

-- DropForeignKey
ALTER TABLE "BusBooking" DROP CONSTRAINT "BusBooking_tourBookingId_fkey";

-- DropIndex
DROP INDEX "BusBooking_busId_seatNumber_key";

-- AlterTable
ALTER TABLE "Bus" DROP COLUMN "arrivalAt",
DROP COLUMN "departureAt",
DROP COLUMN "from",
DROP COLUMN "to",
DROP COLUMN "totalSeats",
ADD COLUMN     "amenities" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "capacity" INTEGER NOT NULL,
ADD COLUMN     "isActive" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "BusBooking" DROP COLUMN "busId",
DROP COLUMN "holdUntil",
DROP COLUMN "seatNumber",
ADD COLUMN     "bookingCode" TEXT NOT NULL,
ADD COLUMN     "currency" TEXT NOT NULL DEFAULT 'INR',
ADD COLUMN     "holdExpiresAt" TIMESTAMP(3),
ADD COLUMN     "totalAmount" DECIMAL(10,2) NOT NULL,
ADD COLUMN     "tripId" UUID NOT NULL,
ALTER COLUMN "tourBookingId" DROP NOT NULL,
DROP COLUMN "status",
ADD COLUMN     "status" "BOOKING_STATUS" NOT NULL DEFAULT 'PENDING';

-- CreateTable
CREATE TABLE "BusTrip" (
    "id" UUID NOT NULL,
    "busId" UUID NOT NULL,
    "sourceCity" TEXT NOT NULL,
    "sourceState" TEXT NOT NULL,
    "destinationCity" TEXT NOT NULL,
    "destinationState" TEXT NOT NULL,
    "departureAt" TIMESTAMP(3) NOT NULL,
    "arrivalAt" TIMESTAMP(3) NOT NULL,
    "pricePerSeat" DECIMAL(10,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "status" "BUS_TRIP_STATUS" NOT NULL DEFAULT 'SCHEDULED',
    "created_At" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_At" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BusTrip_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusTripSeat" (
    "id" UUID NOT NULL,
    "tripId" UUID NOT NULL,
    "seatNumber" TEXT NOT NULL,
    "status" "SEAT_STATUS" NOT NULL DEFAULT 'AVAILABLE',
    "heldByBookingId" UUID,
    "created_At" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_At" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BusTripSeat_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusBookingSeat" (
    "id" UUID NOT NULL,
    "bookingId" UUID NOT NULL,
    "tripSeatId" UUID NOT NULL,
    "seatNumber" TEXT NOT NULL,
    "passengerName" TEXT NOT NULL,
    "passengerAge" INTEGER,
    "created_At" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BusBookingSeat_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BusTrip_sourceCity_destinationCity_departureAt_status_idx" ON "BusTrip"("sourceCity", "destinationCity", "departureAt", "status");

-- CreateIndex
CREATE INDEX "BusTrip_busId_departureAt_idx" ON "BusTrip"("busId", "departureAt");

-- CreateIndex
CREATE INDEX "BusTripSeat_tripId_status_idx" ON "BusTripSeat"("tripId", "status");

-- CreateIndex
CREATE INDEX "BusTripSeat_heldByBookingId_idx" ON "BusTripSeat"("heldByBookingId");

-- CreateIndex
CREATE UNIQUE INDEX "BusTripSeat_tripId_seatNumber_key" ON "BusTripSeat"("tripId", "seatNumber");

-- CreateIndex
CREATE INDEX "BusBookingSeat_tripSeatId_idx" ON "BusBookingSeat"("tripSeatId");

-- CreateIndex
CREATE UNIQUE INDEX "BusBookingSeat_bookingId_tripSeatId_key" ON "BusBookingSeat"("bookingId", "tripSeatId");

-- CreateIndex
CREATE INDEX "Bus_driverId_idx" ON "Bus"("driverId");

-- CreateIndex
CREATE UNIQUE INDEX "BusBooking_bookingCode_key" ON "BusBooking"("bookingCode");

-- CreateIndex
CREATE INDEX "BusBooking_travellerId_idx" ON "BusBooking"("travellerId");

-- CreateIndex
CREATE INDEX "BusBooking_tourBookingId_idx" ON "BusBooking"("tourBookingId");

-- CreateIndex
CREATE INDEX "BusBooking_tripId_status_idx" ON "BusBooking"("tripId", "status");

-- CreateIndex
CREATE INDEX "BusBooking_holdExpiresAt_idx" ON "BusBooking"("holdExpiresAt");

-- AddForeignKey
ALTER TABLE "BusTrip" ADD CONSTRAINT "BusTrip_busId_fkey" FOREIGN KEY ("busId") REFERENCES "Bus"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusTripSeat" ADD CONSTRAINT "BusTripSeat_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "BusTrip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusTripSeat" ADD CONSTRAINT "BusTripSeat_heldByBookingId_fkey" FOREIGN KEY ("heldByBookingId") REFERENCES "BusBooking"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusBooking" ADD CONSTRAINT "BusBooking_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "BusTrip"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusBooking" ADD CONSTRAINT "BusBooking_tourBookingId_fkey" FOREIGN KEY ("tourBookingId") REFERENCES "TourBooking"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusBookingSeat" ADD CONSTRAINT "BusBookingSeat_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "BusBooking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusBookingSeat" ADD CONSTRAINT "BusBookingSeat_tripSeatId_fkey" FOREIGN KEY ("tripSeatId") REFERENCES "BusTripSeat"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
