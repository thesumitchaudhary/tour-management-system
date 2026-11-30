import { prisma } from "../libs/Prisma.js";

import { cacheService } from "./cache.service.js";
import type { MapHotel } from "./overpass.service.js";
import { getSearchArea, type SearchArea } from "./nominatim.service.js";
import { enqueueHotelSync } from "./hotel-sync-queue.service.js";

import {
  getHotelAreaCacheKey,
  getHotelDestinationKey,
} from "../utils/hotelCacheKey.js";

const HOTEL_CACHE_TTL = 24 * 60 * 60;
const DESTINATION_CACHE_TTL = 30 * 24 * 60 * 60;
const HOTEL_SYNC_INTERVAL = 24 * 60 * 60 * 1000;

type AreaMetadata = {
  areaId: string;
  city: string;
  state: string;
  country: string;
  searchArea?: SearchArea;
};

type HotelSearchCache = {
  area: AreaMetadata;
  hotels: MapHotel[];
  lastSyncedAt: string | null;
  syncStatus: "IDLE" | "SYNCING" | "FAILED";
};

async function safeCacheGet<T>(key: string): Promise<T | null> {
  try {
    return await cacheService.get<T>(key);
  } catch (error) {
    console.error("Redis GET error:", error);
    return null;
  }
}

async function safeCacheSet<T>(
  key: string,
  data: T,
  ttl: number,
): Promise<void> {
  try {
    await cacheService.set(key, data, ttl);
  } catch (error) {
    console.error("Redis SET error:", error);
  }
}

async function resolveHotelArea(destination: string) {
  const destinationKey = getHotelDestinationKey(destination);

  // 1. Check Redis destination mapping.
  const cachedAreaId = await safeCacheGet<string>(destinationKey);

  if (cachedAreaId && /^-?\d+$/.test(cachedAreaId)) {
    const existingArea = await prisma.hotelAreaSync.findUnique({
      where: {
        areaId: BigInt(cachedAreaId),
      },
    });

    if (existingArea) {
      return existingArea;
    }
  }

  // 2. Match saved cities before making any external geocoding request.
  const [requestedCity, ...stateParts] = destination.replace(/\bahemdabad\b/gi, "Ahmedabad")
    .split(",")
    .map((part) => part.trim());

  const requestedState = stateParts.filter((part) => part.toLowerCase() !== "india").join(", ");

  if (requestedCity) {
    const matches = await prisma.hotelAreaSync.findMany({
      where: {
        city: {
          equals: requestedCity,
          mode: "insensitive",
        },
        ...(requestedState ? { state: { equals: requestedState, mode: "insensitive" as const } } : {}),
      },
      take: 2,
    });
    const existingArea = matches.length === 1 ? matches[0] : undefined;

    if (existingArea) {
      await safeCacheSet(
        destinationKey,
        existingArea.areaId.toString(),
        DESTINATION_CACHE_TTL,
      );

      return existingArea;
    }
  }

  // 3. Resolve a new destination using Nominatim.
  const resolved = await getSearchArea(destination);

  if (!resolved) return null;
  // Relations have an Overpass area ID. Other OSM objects use a negative
  // tracking key so they cannot be mistaken for an Overpass area.
  const areaId = resolved.osmType === "relation"
    ? BigInt(3_600_000_000 + resolved.osmId)
    : -(BigInt(resolved.osmId) * 2n + (resolved.osmType === "way" ? 1n : 0n));
  const city = resolved.city || resolved.name.split(",")[0]!.trim();
  const state = resolved.state || "Unknown";
  const country = resolved.country || "India";

  // The geocoder may return a canonical city name for a longer input.
  // Reuse an existing sync row even when its OSM object differs.
  const existingArea = await prisma.hotelAreaSync.findFirst({
    where: {
      city: { equals: city, mode: "insensitive" },
      state: { equals: state, mode: "insensitive" },
    },
  });
  if (existingArea) {
    await safeCacheSet(destinationKey, existingArea.areaId.toString(), DESTINATION_CACHE_TTL);
    return existingArea;
  }

  // 4. Create or update the destination tracking record.
  const area = await prisma.hotelAreaSync.upsert({
    where: {
      areaId,
    },
    update: {
      city,
      state,
      country,
    },
    create: {
      areaId,
      city,
      state,
      country,
    },
  });

  // 5. Remember the destination mapping.
  await safeCacheSet(
    destinationKey,
    area.areaId.toString(),
    DESTINATION_CACHE_TTL,
  );

  return { ...area, searchArea: resolved };
}

async function queueHotelSyncIfDue(area: {
  areaId: bigint;
  city: string;
  state: string;
  country: string;
  searchArea?: SearchArea;
}): Promise<boolean> {
  const now = new Date();
  const cutoff = new Date(now.getTime() - HOTEL_SYNC_INTERVAL);

  // Atomically claim this destination for synchronization.
  const claim = await prisma.hotelAreaSync.updateMany({
    where: {
      areaId: area.areaId,
      syncStatus: {
        in: ["IDLE", "FAILED"],
      },
      OR: [
        {
          lastSyncedAt: null,
        },
        {
          lastSyncedAt: {
            lt: cutoff,
          },
        },
      ],
    },
    data: {
      syncStatus: "SYNCING",
      lastAttemptAt: now,
      lastSyncError: null,
    },
  });

  // Another request already claimed it, or its data is fresh.
  if (claim.count === 0) {
    return false;
  }

  try {
    await enqueueHotelSync({
      areaId: area.areaId.toString(),
      city: area.city,
      state: area.state,
      country: area.country,
      ...(area.searchArea ? { searchArea: area.searchArea } : {}),
    });

    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    await prisma.hotelAreaSync.update({
      where: {
        areaId: area.areaId,
      },
      data: {
        syncStatus: "FAILED",
        lastSyncError: message.slice(0, 2000),
      },
    });

    console.error("Could not enqueue hotel sync:", error);

    return false;
  }
}


export async function searchHotelsByDestination(
  destination: string,
) {
  const destinationKey = getHotelDestinationKey(destination);

  // 1. Redis: check destination mapping.
  const cachedAreaId = await safeCacheGet<string>(destinationKey);

  // 2. Redis: check hotel results using the area ID.
  if (cachedAreaId && /^-?\d+$/.test(cachedAreaId)) {
    const cacheKey = getHotelAreaCacheKey(cachedAreaId);

    const cached = await safeCacheGet<HotelSearchCache>(
      cacheKey,
    );

    if (cached?.area?.areaId === cachedAreaId && Array.isArray(cached.hotels)) {
      const lastSyncedAt = cached.lastSyncedAt
        ? new Date(cached.lastSyncedAt).getTime()
        : null;

      const isStale =
        lastSyncedAt === null ||
        Date.now() - lastSyncedAt >= HOTEL_SYNC_INTERVAL;

      if (isStale && cached.syncStatus !== "SYNCING") {
        void queueHotelSyncIfDue({
          areaId: BigInt(cached.area.areaId),
          city: cached.area.city,
          state: cached.area.state,
          country: cached.area.country,
          ...(cached.area.searchArea ? { searchArea: cached.area.searchArea } : {}),
        }).catch((error) => console.error("Hotel background sync failed:", error));
      }

      return {
        ...cached,
        source: "redis" as const,
      };
    }
  }

  // 3. Cache miss: resolve destination and tracking record.
  const area = await resolveHotelArea(destination);

  if (!area) return null;
  const areaId = area.areaId.toString();
  const cacheKey = getHotelAreaCacheKey(areaId);

  // 4. Map imported and active hotels; inactive listings stay hidden.
  const storedHotels = await prisma.hotel.findMany({
    where: {
      city: {
        equals: area.city,
        mode: "insensitive",
      },
      state: {
        equals: area.state,
        mode: "insensitive",
      },
      status: { in: ["ACTIVE", "PENDING"] },
    },
    select: { osmId: true, name: true, latitude: true, longitude: true, website: true },
    orderBy: {
      name: "asc",
    },
  });

  const hotels: MapHotel[] = storedHotels.flatMap((hotel) =>
    hotel.latitude === null || hotel.longitude === null ? [] : [{
      id: hotel.osmId,
      name: hotel.name,
      latitude: Number(hotel.latitude),
      longitude: Number(hotel.longitude),
      website: hotel.website,
      listedCharge: null,
    }],
  );

  // 5. Prepare response and cache it BEFORE queuing.
  // This ordering prevents the worker from deleting the cache
  // and then having this request accidentally write stale data again.
  const response: HotelSearchCache = {
    area: {
      areaId,
      city: area.city,
      state: area.state,
      country: area.country,
      ...("searchArea" in area ? { searchArea: area.searchArea } : {}),
    },
    hotels,
    lastSyncedAt: area.lastSyncedAt?.toISOString() ?? null,
    syncStatus: area.syncStatus,
  };

  await safeCacheSet(
    cacheKey,
    response,
    HOTEL_CACHE_TTL,
  );

  // 6. Start background sync if the destination is due.
  void queueHotelSyncIfDue(area).catch((error) =>
    console.error("Hotel background sync failed:", error),
  );

  return {
    ...response,
    source: "postgres" as const,
  };
}