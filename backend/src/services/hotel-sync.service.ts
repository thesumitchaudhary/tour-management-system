import type { OSMHotelElement } from "./overpass.service.js";
import { prisma } from "../libs/prisma.js";
import { escapeIdentifier } from "pg";

export type HotelSyncArea = {
  city: string;
  state: string;
  country: string;
};

type NormalizedHotel = {
  osmId: string;
  name: string;
  description: string | null;
  website: string | null;
  phone: string | null;
  address: string | null;
  city: string;
  state: string;
  country: string;
  latitude: number;
  longitude: number;
};

export function normalizeAndDeduplicateHotels(
  elements: OSMHotelElement[],
  area: HotelSyncArea,
): NormalizedHotel[] {
  const uniqueHotels = new Map<string, NormalizedHotel>();

  for (const element of elements) {
    const tags = element.tags ?? {};

    const name = tags.name?.trim();
    const latitude = element.lat ?? element.center?.lat;
    const longitude = element.lon ?? element.center?.lon;

    if (
      !name ||
      latitude == null ||
      longitude == null ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      continue;
    }

    const osmId = `${element.type}/${element.id}`;

    const addressParts = [
      tags["addr:housenumber"],
      tags["addr:street"],
      tags["addr:suburb"],
      tags["addr:postcode"],
    ].filter(Boolean);

    const hotel: NormalizedHotel = {
      osmId,
      name,
      description: tags.description ?? null,
      website: tags.website ?? tags["contact:website"] ?? null,
      phone: tags.phone ?? tags["contact:phone"] ?? null,
      address:
        tags["addr:full"] ??
        (addressParts.length ? addressParts.join(", ") : null),
      city: tags["addr:city"] ?? area.city,
      state: area.state,
      country: area.country,
      latitude: Number(latitude.toFixed(7)),
      longitude: Number(longitude.toFixed(7)),
    };

    uniqueHotels.set(osmId, hotel);
  }

  return [...uniqueHotels.values()];
}

function sameCoordinate(
  current: { toString(): string } | null,
  next: number,
): boolean {
  if (current === null) return false;

  return Number(current.toString()).toFixed(7) ===
    next.toFixed(7);
}

function hasHotelChanged(
  existing: {
    name: string;
    description: string | null;
    website: string | null;
    phone: string | null;
    address: string | null;
    city: string;
    state: string;
    country: string;
    latitude: { toString(): string } | null;
    longitude: { toString(): string } | null;
  },
  incoming: NormalizedHotel,
): boolean {
  return (
    existing.name !== incoming.name ||
    existing.description !== incoming.description ||
    existing.website !== incoming.website ||
    existing.phone !== incoming.phone ||
    existing.address !== incoming.address ||
    existing.city !== incoming.city ||
    existing.state !== incoming.state ||
    existing.country !== incoming.country ||
    !sameCoordinate(existing.latitude, incoming.latitude) ||
    !sameCoordinate(existing.longitude, incoming.longitude)
  );
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];

  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }

  return chunks;
}

export async function syncHotelsToDatabase(
  hotels: NormalizedHotel[],
) {
  if (hotels.length === 0) {
    return {
      inserted: 0,
      updated: 0,
      unchanged: 0,
    };
  }

  const existingHotels = await prisma.hotel.findMany({
    where: {
      osmId: {
        in: hotels.map((hotel) => hotel.osmId),
      },
    },
  });

  const existingMap = new Map(
    existingHotels.map((hotel) => [hotel.osmId, hotel]),
  );

  const newHotels: NormalizedHotel[] = [];
  const changedHotels: NormalizedHotel[] = [];

  let unchanged = 0;

  for (const incoming of hotels) {
    const existing = existingMap.get(incoming.osmId);

    if (!existing) {
      newHotels.push(incoming);
      continue;
    }

    if (hasHotelChanged(existing, incoming)) {
      changedHotels.push(incoming);
    } else {
      unchanged++;
    }
  }

  // Insert new hotels in batches.
  let inserted = 0;

  for (const batch of chunkArray(newHotels, 500)) {
    const result = await prisma.hotel.createMany({
      data: batch.map((hotel) => ({
        ...hotel,
        status: "PENDING" as const,
      })),
      skipDuplicates: true,
    });

    inserted += result.count;
  }

  // Update only the hotels whose OSM fields changed.
  for (const batch of chunkArray(changedHotels, 50)) {
    await prisma.$transaction(
      batch.map((hotel) =>
        prisma.hotel.update({
          where: {
            osmId: hotel.osmId,
          },
          data: {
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

  return {
    inserted,
    updated: changedHotels.length,
    unchanged,
  };
}