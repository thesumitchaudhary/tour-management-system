import assert from "node:assert/strict";
import { after, test } from "node:test";
import { searchHotelsByDestination } from "../src/services/hotel-search.service.js";
import { getHotelsInArea } from "../src/services/overpass.service.js";
import { prisma } from "../src/libs/Prisma.js";
import { cacheService } from "../src/services/cache.service.js";
import { connection, cacheConnection } from "../src/config/redisConnection.js";
import { hotelSyncQueue } from "../src/queues/hotel-sync.queue.js";

// Keep regression checks independent of running PostgreSQL/Redis/OSM services.
connection.disconnect();
cacheConnection.disconnect();
const originalFetch = globalThis.fetch;
const cache = new Map<string, unknown>();
cacheService.get = async <T>(key: string) => (cache.get(key) as T) ?? null;
cacheService.set = async <T>(key: string, value: T) => { cache.set(key, value); };
let canonicalArea: any = null;
let creates = 0;
(prisma.hotelAreaSync as any).findMany = async () => [];
(prisma.hotelAreaSync as any).findFirst = async () => canonicalArea;
(prisma.hotelAreaSync as any).upsert = async ({ create }: any) => {
  creates++;
  return { ...create, lastSyncedAt: null, syncStatus: "IDLE" };
};
(prisma.hotelAreaSync as any).updateMany = async () => ({ count: 0 });
(prisma.hotel as any).findMany = async () => [{
  osmId: "node/1", name: "Saved hotel", latitude: "23.02", longitude: "72.57", website: null,
}];
after(async () => {
  globalThis.fetch = originalFetch;
  await hotelSyncQueue.close();
  await prisma.$disconnect();
});

test("node, way and relation destinations return hotels and use the correct Overpass selector", async () => {
  for (const osmType of ["node", "way", "relation"] as const) {
    cache.clear();
    const city = `Regression ${osmType}`;
    let selector = "";
    const south = osmType === "way" ? 25 : 23;
    globalThis.fetch = async (input, init) => {
      if (String(input).includes("nominatim")) {
        return Response.json([{
          osm_type: osmType, osm_id: 123, display_name: `${city}, Gujarat, India`,
          boundingbox: [String(south), String(south + 1), "72", "73"],
          address: { city, state: "Gujarat", country: "India" },
        }]);
      }
      selector = new URLSearchParams(String(init?.body)).get("data") ?? "";
      return Response.json({ elements: [] });
    };
    const result = await searchHotelsByDestination(city);
    assert.ok(result);
    assert.equal(result.hotels[0]?.latitude, 23.02);
    assert.equal(result.source, "postgres");
    assert.equal(result.area.areaId, osmType === "relation" ? "3600000123" : osmType === "node" ? "-246" : "-247");
    assert.ok(result.area.searchArea);
    await getHotelsInArea(result.area.searchArea);
    assert.ok(selector.includes(osmType === "relation" ? "area(3600000123)" : `(${south},72,${south + 1},73)`));
    const cached = await searchHotelsByDestination(city);
    assert.equal(cached?.source, "redis");
  }
});

test("canonical city from a point result reuses the saved area instead of creating a duplicate", async () => {
  cache.clear();
  canonicalArea = { areaId: 3600099999n, city: "Ahmedabad", state: "Gujarat", country: "India", lastSyncedAt: new Date(), syncStatus: "IDLE" };
  globalThis.fetch = async () => Response.json([{
    osm_type: "node", osm_id: 456, display_name: "Ahmedabad, Gujarat, India",
    boundingbox: ["23", "24", "72", "73"],
    address: { city: "Ahmedabad", state: "Gujarat", country: "India" },
  }]);
  const before = creates;
  const result = await searchHotelsByDestination("Ahmedabad city, Gujarat");
  assert.equal(result?.area.areaId, "3600099999");
  assert.equal(creates, before);
});
