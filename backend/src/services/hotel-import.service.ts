import { HotelStatus } from "../generated/prisma/enums.js";
import { prisma } from "../libs/Prisma.js";

type OSMHotel = {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  center?: {
    lat: number;
    lon: number;
  };
  tags?: Record<string, string>;
};

export type HotelImportArea = {
  city: string;
  state: string;
  country: string;
};

type ListedHotel = {
  id: string | number;
  name: string;
  latitude: number;
  longitude: number;
  website?: string | null;
};

type HotelWrite = {
  osmId: string;
  name: string;
  description: string | null;
  website: string | null;
  phone: string | null;
  address: string | null;
  city: string;
  state: string;
  country: string;
  latitude: string;
  longitude: string;
  partial: boolean;
};

const UPSERT_CHUNK = 20;

export function resolveHotelPlace(area: {
  name?: string;
  city?: string;
  state?: string;
  country?: string;
}): HotelImportArea {
  const parts = (area.name ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  const country = area.country?.trim() || parts.at(-1) || "India";
  const state =
    area.state?.trim() ||
    (parts.length >= 3 ? parts.at(-2) : undefined) ||
    "Unknown";
  const city = area.city?.trim() || parts[0] || "Unknown";

  return { city, state, country };
}

export async function importHotels(
  elements: OSMHotel[],
  area: HotelImportArea,
): Promise<number> {
  const rows: HotelWrite[] = [];

  for (const element of elements) {
    const tags = element.tags ?? {};
    const latitude = element.lat ?? element.center?.lat;
    const longitude = element.lon ?? element.center?.lon;
    const coords = toCoordinates(latitude, longitude);

    if (!coords) continue;

    const address = [
      tags["addr:housenumber"],
      tags["addr:street"],
      tags["addr:suburb"],
      tags["addr:postcode"],
    ]
      .map((part) => part?.trim())
      .filter(Boolean)
      .join(", ");

    rows.push({
      osmId: `${element.type}/${element.id}`,
      name: tags.name?.trim() || "Unnamed hotel",
      description: tags.description?.trim() || null,
      website: httpUrl(tags.website ?? tags["contact:website"]),
      phone: textOrNull(tags.phone ?? tags["contact:phone"]),
      address: address || null,
      city: textOrNull(tags["addr:city"] ?? tags["addr:town"]) || area.city,
      state: textOrNull(tags["addr:state"]) || area.state,
      country: textOrNull(tags["addr:country"]) || area.country,
      latitude: coords.latitude,
      longitude: coords.longitude,
      partial: false,
    });
  }

  return upsertHotels(rows);
}

export async function importMissingHotels(
  hotels: ListedHotel[],
  area: HotelImportArea,
): Promise<number> {
  const rows = hotels.flatMap((hotel) => {
    const osmId = String(hotel.id);
    const coords = toCoordinates(hotel.latitude, hotel.longitude);

    if (!/^(node|way|relation)\/\d+$/.test(osmId) || !coords) return [];

    return [
      {
        osmId,
        name: hotel.name.trim() || "Unnamed hotel",
        description: null,
        website: httpUrl(hotel.website),
        phone: null,
        address: null,
        city: area.city,
        state: area.state,
        country: area.country,
        latitude: coords.latitude,
        longitude: coords.longitude,
        partial: true,
      },
    ];
  });

  if (rows.length === 0) return 0;

  const existing = await prisma.hotel.findMany({
    where: { osmId: { in: rows.map((row) => row.osmId) } },
    select: { osmId: true },
  });
  const stored = new Set(existing.map((hotel) => hotel.osmId));

  return upsertHotels(rows.filter((row) => !stored.has(row.osmId)));
}

async function upsertHotels(rows: HotelWrite[]): Promise<number> {
  const unique = new Map<string, HotelWrite>();

  for (const row of rows) unique.set(row.osmId, row);

  const hotels = [...unique.values()];

  for (let index = 0; index < hotels.length; index += UPSERT_CHUNK) {
    const chunk = hotels.slice(index, index + UPSERT_CHUNK);

    await prisma.$transaction(
      chunk.map((hotel) =>
        prisma.hotel.upsert({
          where: { osmId: hotel.osmId },
          create: {
            osmId: hotel.osmId,
            name: hotel.name,
            description: hotel.description,
            website: hotel.website,
            phone: hotel.phone,
            address: hotel.address,
            city: hotel.city,
            state: hotel.state,
            country: hotel.country,
            latitude: hotel.latitude,
            longitude: hotel.longitude,
            status: HotelStatus.PENDING,
          },
          update: hotel.partial
            ? {
                name: hotel.name,
                website: hotel.website,
                city: hotel.city,
                state: hotel.state,
                country: hotel.country,
                latitude: hotel.latitude,
                longitude: hotel.longitude,
              }
            : {
                name: hotel.name,
                description: hotel.description,
                website: hotel.website,
                phone: hotel.phone,
                address: hotel.address,
                city: hotel.city,
                state: hotel.state,
                country: hotel.country,
                latitude: hotel.latitude,
                longitude: hotel.longitude,
              },
        }),
      ),
    );
  }

  return hotels.length;
}

function toCoordinates(
  latitude: number | undefined,
  longitude: number | undefined,
): { latitude: string; longitude: string } | null {
  if (
    typeof latitude !== "number" ||
    typeof longitude !== "number" ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180
  ) {
    return null;
  }

  return {
    latitude: latitude.toFixed(7),
    longitude: longitude.toFixed(7),
  };
}

function httpUrl(value: string | null | undefined): string | null {
  const website = value?.trim() ?? "";
  return /^https?:\/\//i.test(website) ? website : null;
}

function textOrNull(value: string | undefined): string | null {
  const text = value?.trim();
  return text ? text : null;
}
