/*
  Warnings:

  - You are about to drop the column `pricePerNight` on the `HotelRoom` table. All the data in the column will be lost.
  - You are about to drop the column `roomNumber` on the `HotelRoom` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[osmId]` on the table `Hotel` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[hotelId,roomType]` on the table `HotelRoom` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `city` to the `Hotel` table without a default value. This is not possible if the table is not empty.
  - Added the required column `osmId` to the `Hotel` table without a default value. This is not possible if the table is not empty.
  - Added the required column `state` to the `Hotel` table without a default value. This is not possible if the table is not empty.
  - Added the required column `capacity` to the `HotelRoom` table without a default value. This is not possible if the table is not empty.
  - Added the required column `roomName` to the `HotelRoom` table without a default value. This is not possible if the table is not empty.
  - Added the required column `totalRooms` to the `HotelRoom` table without a default value. This is not possible if the table is not empty.
  - Changed the type of `roomType` on the `HotelRoom` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.

*/
-- CreateEnum
CREATE TYPE "HotelStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'PENDING');

-- CreateEnum
CREATE TYPE "RoomType" AS ENUM ('STANDARD', 'DELUXE', 'SUPER_DELUXE', 'SUITE', 'FAMILY');

-- DropForeignKey
ALTER TABLE "HotelRoom" DROP CONSTRAINT "HotelRoom_hotelId_fkey";

-- DropIndex
DROP INDEX "HotelRoom_hotelId_roomNumber_key";

-- AlterTable
ALTER TABLE "Hotel" ADD COLUMN     "city" TEXT NOT NULL,
ADD COLUMN     "country" TEXT NOT NULL DEFAULT 'India',
ADD COLUMN     "osmId" TEXT NOT NULL,
ADD COLUMN     "phone" TEXT,
ADD COLUMN     "state" TEXT NOT NULL,
ADD COLUMN     "status" "HotelStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "website" TEXT,
ALTER COLUMN "address" DROP NOT NULL;

-- AlterTable
ALTER TABLE "HotelBooking" ADD COLUMN     "currency" TEXT NOT NULL DEFAULT 'INR',
ADD COLUMN     "numberOfRooms" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "HotelRoom" DROP COLUMN "pricePerNight",
DROP COLUMN "roomNumber",
ADD COLUMN     "amenities" TEXT[],
ADD COLUMN     "capacity" INTEGER NOT NULL,
ADD COLUMN     "roomName" TEXT NOT NULL,
ADD COLUMN     "totalRooms" INTEGER NOT NULL,
DROP COLUMN "roomType",
ADD COLUMN     "roomType" "RoomType" NOT NULL;

-- CreateTable
CREATE TABLE "HotelPrice" (
    "id" UUID NOT NULL,
    "roomId" UUID NOT NULL,
    "pricePerNight" DECIMAL(10,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "validFrom" TIMESTAMP(3) NOT NULL,
    "validTo" TIMESTAMP(3) NOT NULL,
    "created_At" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_At" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HotelPrice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HotelReview" (
    "id" UUID NOT NULL,
    "hotelId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "rating" INTEGER NOT NULL,
    "comment" TEXT,
    "created_At" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_At" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HotelReview_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "HotelPrice_roomId_validFrom_validTo_idx" ON "HotelPrice"("roomId", "validFrom", "validTo");

-- CreateIndex
CREATE INDEX "HotelReview_hotelId_idx" ON "HotelReview"("hotelId");

-- CreateIndex
CREATE INDEX "HotelReview_userId_idx" ON "HotelReview"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "HotelReview_hotelId_userId_key" ON "HotelReview"("hotelId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "Hotel_osmId_key" ON "Hotel"("osmId");

-- CreateIndex
CREATE INDEX "Hotel_city_state_idx" ON "Hotel"("city", "state");

-- CreateIndex
CREATE INDEX "Hotel_status_idx" ON "Hotel"("status");

-- CreateIndex
CREATE INDEX "HotelBooking_roomId_checkIn_checkOut_idx" ON "HotelBooking"("roomId", "checkIn", "checkOut");

-- CreateIndex
CREATE INDEX "HotelBooking_travellerId_idx" ON "HotelBooking"("travellerId");

-- CreateIndex
CREATE INDEX "HotelRoom_hotelId_idx" ON "HotelRoom"("hotelId");

-- CreateIndex
CREATE UNIQUE INDEX "HotelRoom_hotelId_roomType_key" ON "HotelRoom"("hotelId", "roomType");

-- AddForeignKey
ALTER TABLE "HotelRoom" ADD CONSTRAINT "HotelRoom_hotelId_fkey" FOREIGN KEY ("hotelId") REFERENCES "Hotel"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HotelPrice" ADD CONSTRAINT "HotelPrice_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "HotelRoom"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HotelReview" ADD CONSTRAINT "HotelReview_hotelId_fkey" FOREIGN KEY ("hotelId") REFERENCES "Hotel"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HotelReview" ADD CONSTRAINT "HotelReview_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
