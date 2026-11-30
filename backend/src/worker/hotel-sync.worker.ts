import { Worker, type Job } from "bullmq";

import { connection } from "../config/redisConnection.js";
import { cacheService } from "../services/cache.service.js";
import { getHotelAreaCacheKey } from "../utils/hotelCacheKey.js";
import { prisma } from "../libs/Prisma.js";

import { getSearchArea } from "../services/nominatim.service.js";
import { getHotelsInArea, getHotelsByAreaId } from "../services/overpass.service.js";

import {
  normalizeAndDeduplicateHotels,
  syncHotelsToDatabase,
} from "../services/hotel-sync.service.js";

import type { HotelSyncJobData } from "../queues/hotel-sync.queue.js";

async function processHotelSync(job: Job<HotelSyncJobData>) {
  const { areaId, city, state, country } = job.data;

  if (!/^-?\d+$/.test(areaId)) {
    throw new Error("Invalid OSM area ID");
  }

  const databaseAreaId = BigInt(areaId);

  console.log(`Starting hotel sync: ${city}, ${state}`);

  // The tracking record must be created before
  // the job is enqueued. Step 4 will do this.
  const area = await prisma.hotelAreaSync.findUnique({
    where: {
      areaId: databaseAreaId,
    },
  });

  if (!area) {
    throw new Error(
      `HotelAreaSync record not found for ${city}`,
    );
  }

  await prisma.hotelAreaSync.update({
    where: {
      areaId: databaseAreaId,
    },
    data: {
      syncStatus: "SYNCING",
      lastAttemptAt: new Date(),
      lastSyncError: null,
    },
  });

  try {
    // 1. Fetch latest OSM hotels.
    let searchArea = job.data.searchArea;
    if (databaseAreaId < 0n && !searchArea) {
      searchArea = await getSearchArea(`${city}, ${state}, ${country}`) ?? undefined;
      if (!searchArea) throw new Error("Destination not found for hotel sync");
    }
    const osmHotels = searchArea
      ? await getHotelsInArea(searchArea)
      : await getHotelsByAreaId(areaId);

    // 2. Normalize and remove duplicates.
    const uniqueHotels = normalizeAndDeduplicateHotels(
      osmHotels.elements,
      { city, state, country },
    );

    // 3. Synchronize with PostgreSQL.
    const result = await syncHotelsToDatabase(uniqueHotels);

    // 4. Mark synchronization successful.
    await prisma.hotelAreaSync.update({
      where: {
        areaId: databaseAreaId,
      },
      data: {
        syncStatus: "IDLE",
        lastSyncedAt: new Date(),
        lastSyncError: null,
      },
    });

    try {
      await cacheService.delete(getHotelAreaCacheKey(areaId));
    } catch (error) {
      console.error("Could not invalidate hotel cache:", error);
    }

    console.log(`Hotel sync completed: ${city}`, result);

    return {
      success: true,
      city,
      ...result,
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : String(error);

    // Save failure information for admin/debugging.
    try {
      await prisma.hotelAreaSync.update({
        where: {
          areaId: databaseAreaId,
        },
        data: {
          syncStatus: "FAILED",
          lastSyncError: message.slice(0, 2000),
        },
      });
    } catch (trackingError) {
      console.error(
        "Could not update HotelAreaSync failure status:",
        trackingError,
      );
    }

    console.error(`Hotel sync failed: ${city}`, message);

    // Important: rethrow so BullMQ knows the job failed
    // and can apply its retry configuration.
    throw error;
  }
}

export const hotelSyncWorker = new Worker<
  HotelSyncJobData,
  Awaited<ReturnType<typeof processHotelSync>>
>(
  "hotel-sync",
  processHotelSync,
  {
    connection,
    concurrency: 1,
  },
);

hotelSyncWorker.on("completed", (job, result) => {
  console.log(`Job completed: ${job.id}`, result);
});

hotelSyncWorker.on("failed", (job, error) => {
  console.error(`Job failed: ${job?.id}`, error.message);
});

hotelSyncWorker.on("error", (error) => {
  console.error("Hotel worker error:", error);
});

console.log("Hotel sync worker is running...");

async function shutdown() {
  console.log("Shutting down hotel worker...");

  await hotelSyncWorker.close();
  await prisma.$disconnect();
  await connection.quit();

  process.exit(0);
}

process.once("SIGINT", () => {
  void shutdown();
});

process.once("SIGTERM", () => {
  void shutdown();
});