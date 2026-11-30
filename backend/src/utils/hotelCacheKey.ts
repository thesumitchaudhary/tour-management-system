function normalizeDestination(destination: string) {
  return destination
    .trim()
    .toLowerCase()
    .replace(/\bahemdabad\b/g, "ahmedabad")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

// Destination -> OSM area ID
export const getHotelDestinationKey = (destination: string) =>
  `hotels:destination:${normalizeDestination(destination)}`;

// OSM area ID -> hotel search results
export const getHotelAreaCacheKey = (
  areaId: string | bigint,
) => `hotels:area:${areaId.toString()}`;