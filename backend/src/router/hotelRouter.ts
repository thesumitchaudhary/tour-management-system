import { Router } from "express";
import {
  getNearbyHotels,
  getHotelsInArea,
  OverpassUnavailableError,
  type MapHotel,
} from "../services/overpass.service.js";
import { getSearchArea } from "../services/nominatim.service.js";
import { sendError, sendSuccess } from "../utils/apiTypes.js";
import { cacheService } from "../services/cache.service.js";
import { getHotelCacheKey } from "../utils/hotelCacheKey.js";
import {
  importHotels,
  importMissingHotels,
  resolveHotelPlace,
} from "../services/hotel-import.service.js";

const router = Router();

type CachedHotelSearch = {
  area: NonNullable<Awaited<ReturnType<typeof getSearchArea>>>;
  hotels: MapHotel[];
};

const HOTEL_CACHE_TTL = 12 * 60 * 60;

// Cache operations should not break hotel search if Redis is unavailable.
async function getCache<T>(key: string): Promise<T | null> {
  try {
    return await cacheService.get<T>(key);
  } catch (error) {
    console.error("Redis cache read failed:", error);
    return null;
  }
}

async function setCache<T>(
  key: string,
  data: T,
  ttl: number,
): Promise<void> {
  try {
    await cacheService.set<T>(key, data, ttl);
  } catch (error) {
    console.error("Redis cache write failed:", error);
  }
}

async function storeHotels(
  save: () => Promise<number>,
): Promise<void> {
  try {
    const saved = await save();
    if (saved > 0) console.log(`Stored ${saved} hotels`);
  } catch (error) {
    console.error("Hotel import failed:", error);
  }
}

router.get("/", async (req, res) => {
  const { destination, checkIn, checkOut } = req.query;

  // ==========================================
  // DESTINATION SEARCH
  // ==========================================
  if (destination !== undefined) {
    if (
      typeof destination !== "string" ||
      !destination.trim() ||
      destination.length > 200
    ) {
      sendError(res, 400, "Provide a destination up to 200 characters");
      return;
    }

    const validDate = (value: unknown): value is string =>
      typeof value === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      Number.isFinite(Date.parse(value)) &&
      new Date(value).toISOString().slice(0, 10) === value;

    if (
      (checkIn !== undefined && !validDate(checkIn)) ||
      (checkOut !== undefined &&
        (!validDate(checkOut) ||
          !validDate(checkIn) ||
          checkOut <= checkIn))
    ) {
      sendError(
        res,
        400,
        "Provide a valid check-in date and a later check-out date",
      );
      return;
    }

    try {
      const cacheKey = getHotelCacheKey(destination.trim());

      // 1. Check Redis
      const cachedData = await getCache<CachedHotelSearch>(cacheKey);

      if (
        cachedData?.area &&
        typeof cachedData.area.name === "string" &&
        Array.isArray(cachedData.area.bounds) &&
        Array.isArray(cachedData.hotels)
      ) {
        console.log("Hotel cache HIT:", cacheKey);

        await storeHotels(() =>
          importMissingHotels(
            cachedData.hotels,
            resolveHotelPlace(cachedData.area),
          ),
        );

        sendSuccess(res, 200, "Hotels loaded", {
          destination: cachedData.area.name,
          bounds: cachedData.area.bounds,
          checkIn: checkIn ?? null,
          checkOut: checkOut ?? null,
          hotels: cachedData.hotels,
        });

        return;
      }

      console.log("Hotel cache MISS:", cacheKey);

      // 2. Resolve destination using Nominatim
      const area = await getSearchArea(destination.trim());

      if (!area) {
        sendError(
          res,
          404,
          "Destination not found in India. Try a city and state.",
        );
        return;
      }

      // 3. Fetch hotels using Overpass and store them
      const loaded = await getHotelsInArea(area);
      const hotels = loaded.hotels;

      await storeHotels(() =>
        importHotels(loaded.elements, resolveHotelPlace(area)),
      );

      // 4. Cache area and hotels for 12 hours
      await setCache<CachedHotelSearch>(
        cacheKey,
        { area, hotels },
        HOTEL_CACHE_TTL,
      );

      // 5. Return response
      sendSuccess(res, 200, "Hotels loaded", {
        destination: area.name,
        bounds: area.bounds,
        checkIn: checkIn ?? null,
        checkOut: checkOut ?? null,
        hotels,
      });
    } catch (error) {
      if (error instanceof OverpassUnavailableError) {
        res.setHeader("Retry-After", error.retryAfter);

        sendError(
          res,
          503,
          `${error.message} Try again in ${error.retryAfter} seconds.`,
        );
        return;
      }

      console.error("Hotel destination search failed:", error);

      sendError(res, 502, "Unable to load hotels. Please try again later.");
    }

    return;
  }

  // ==========================================
  // NEARBY HOTEL SEARCH
  // ==========================================

  const { lat, lon, radius = "5000" } = req.query;

  if (
    typeof lat !== "string" ||
    lat.trim() === "" ||
    typeof lon !== "string" ||
    lon.trim() === "" ||
    typeof radius !== "string" ||
    radius.trim() === ""
  ) {
    sendError(res, 400, "Provide lat, lon, and an optional radius in meters");
    return;
  }

  const latitude = Number(lat);
  const longitude = Number(lon);
  const searchRadius = Number(radius);

  if (
    !Number.isFinite(latitude) ||
    Math.abs(latitude) > 90 ||
    !Number.isFinite(longitude) ||
    Math.abs(longitude) > 180 ||
    !Number.isFinite(searchRadius) ||
    searchRadius <= 0 ||
    searchRadius > 10_000
  ) {
    sendError(
      res,
      400,
      "Use valid coordinates and a radius greater than 0 and up to 10000 meters",
    );
    return;
  }

  try {
    // 1. Generate nearby cache key
    const cacheKey = `hotels:nearby:${latitude}:${longitude}:${searchRadius}`;

    // 2. Check Redis
    const cachedHotels = await getCache<MapHotel[]>(cacheKey);

    if (Array.isArray(cachedHotels)) {
      console.log("Nearby hotel cache HIT:", cacheKey);

      await storeHotels(() =>
        importMissingHotels(cachedHotels, {
          city: "Unknown",
          state: "Unknown",
          country: "India",
        }),
      );

      sendSuccess(res, 200, "Nearby hotels loaded", cachedHotels);
      return;
    }

    console.log("Nearby hotel cache MISS:", cacheKey);

    // 3. Fetch hotels from Overpass and store them
    const loaded = await getNearbyHotels(
      latitude,
      longitude,
      searchRadius,
    );
    const hotels = loaded.hotels;

    await storeHotels(() =>
      importHotels(loaded.elements, {
        city: "Unknown",
        state: "Unknown",
        country: "India",
      }),
    );

    // 4. Cache nearby hotels for 12 hours
    await setCache(cacheKey, hotels, HOTEL_CACHE_TTL);

    // 5. Return response
    sendSuccess(res, 200, "Nearby hotels loaded", hotels);
  } catch (error) {
    if (error instanceof OverpassUnavailableError) {
      res.setHeader("Retry-After", error.retryAfter);

      sendError(
        res,
        503,
        `${error.message} Try again in ${error.retryAfter} seconds.`,
      );
      return;
    }

    console.error("Hotel map request failed:", error);

    sendError(res, 502, "Unable to load nearby hotels. Please try again later.");
  }
});

export default router;