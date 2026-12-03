import { isatty } from "node:tty";
import { prisma } from "../libs/Prisma.js";
import type { CreateBusInput } from "../validators/bus.validator.js";
import type { GetBusesQuery } from "../validators/bus.validator.js";

type ServiceError = Error & {
  statusCode: number;
};

function createServiceError(message: string, statusCode: number): ServiceError {
  const error = new Error(message) as ServiceError;
  error.statusCode = statusCode;

  return error;
}

function getPrismaErrorCode(error: unknown): string | undefined {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string"
  ) {
    return error.code;
  }

  return undefined;
}

export async function createBus(input: CreateBusInput) {
  const busNumber = input.busNumber.trim().toUpperCase();

  // 1. Check duplicate bus number
  const existingBus = await prisma.bus.findUnique({
    where: {
      busNumber,
    },
    select: {
      id: true,
    },
  });

  if (existingBus) {
    throw createServiceError("Bus number already exists", 409);
  }

  // 2. Verify driver when driverId is provided
  if (input.driverId) {
    const driver = await prisma.user.findUnique({
      where: {
        id: input.driverId,
      },
      select: {
        id: true,
        role: true,
      },
    });

    if (!driver) {
      throw createServiceError("Driver not found", 404);
    }

    if (driver.role !== "BUSDRIVER") {
      throw createServiceError("Selected user is not a bus driver", 400);
    }
  }

  // 3. Create bus
  try {
    const bus = await prisma.bus.create({
      data: {
        busNumber,
        busType: input.busType,
        capacity: input.capacity,
        amenities: input.amenities,
        driver: input.driverId
          ? {
              connect: {
                id: input.driverId,
              },
            }
          : undefined,
      },
      include: {
        driver: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            role: true,
          },
        },
      },
    });

    return bus;
  } catch (error) {
    // Handle duplicate insert caused by concurrent requests.
    const prismaCode = getPrismaErrorCode(error);

    if (prismaCode === "P2002") {
      throw createServiceError("Bus number already exists", 409);
    }

    if (prismaCode === "P2003") {
      throw createServiceError("Invalid driver reference", 400);
    }

    throw error;
  }
}

export async function getAllBuses(filters: GetBusesQuery) {
  const { page, limit, busType, isActive, search } = filters;

  const skip = (page - 1) * limit;

  const where = {
    ...(busType && {
      busType,
    }),

    ...(isActive !== undefined && {
      isActive,
    }),

    ...(search && {
      busNumber: {
        contains: search,
        mode: "insensitive" as const,
      },
    }),
  };

  const [buses, total] = await prisma.$transaction([
    prisma.bus.findMany({
      where,
      skip,
      take: limit,

      orderBy: {
        created_At: "desc",
      },

      include: {
        driver: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            role: true,
          },
        },
      },
    }),

    prisma.bus.count({
      where,
    }),
  ]);

  return {
    buses,

    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      hasNextPage: page * limit < total,
      hasPreviousPage: page > 1,
    },
  };
}