import { prisma } from "../libs/Prisma.js";
import type { CreateBusTripInput } from "../validators/bus-trip.validator.js";
import type { GetBusTripsQuery } from "../validators/bus-trip.validator.js";
import type { UpdateBusTripInput } from "../validators/bus-trip.validator.js";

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

export async function createBusTrip(input: CreateBusTripInput) {
  const MAX_RETRIES = 3;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const trip = await prisma.$transaction(
        async (tx) => {
          // 1. Find the selected bus.
          const bus = await tx.bus.findUnique({
            where: {
              id: input.busId,
            },
            select: {
              id: true,
              busNumber: true,
              capacity: true,
              isActive: true,
            },
          });

          if (!bus) {
            throw createServiceError("Bus not found", 404);
          }

          // 2. Only active buses can receive new trips.
          if (!bus.isActive) {
            throw createServiceError(
              "Cannot create a trip for an inactive bus",
              409,
            );
          }

          // 3. Check overlapping scheduled or ongoing trips.
          const overlappingTrip = await tx.busTrip.findFirst({
            where: {
              busId: bus.id,

              status: {
                in: ["SCHEDULED", "IN_PROGRESS"],
              },

              departureAt: {
                lt: input.arrivalAt,
              },

              arrivalAt: {
                gt: input.departureAt,
              },
            },
            select: {
              id: true,
              sourceCity: true,
              destinationCity: true,
              departureAt: true,
              arrivalAt: true,
            },
          });

          if (overlappingTrip) {
            throw createServiceError(
              "This bus already has another trip during the selected time",
              409,
            );
          }

          // 4. Generate seats using actual bus capacity.
          const seats = Array.from({ length: bus.capacity }, (_, index) => ({
            seatNumber: `S${index + 1}`,
            status: "AVAILABLE" as const,
          }));

          // 5. Create trip and seats atomically.
          const createdTrip = await tx.busTrip.create({
            data: {
              busId: bus.id,

              sourceCity: input.sourceCity,
              sourceState: input.sourceState,

              destinationCity: input.destinationCity,
              destinationState: input.destinationState,

              departureAt: input.departureAt,
              arrivalAt: input.arrivalAt,

              pricePerSeat: input.pricePerSeat,
              currency: input.currency ?? "INR",

              seats: {
                create: seats,
              },
            },

            include: {
              bus: {
                select: {
                  id: true,
                  busNumber: true,
                  busType: true,
                  capacity: true,
                },
              },

              seats: {
                orderBy: {
                  seatNumber: "asc",
                },
              },
            },
          });

          return createdTrip;
        },
        {
          isolationLevel: "Serializable",
        },
      );

      return trip;
    } catch (error) {
      const prismaCode = getPrismaErrorCode(error);

      // Handle concurrent trip creation conflicts.
      if (prismaCode === "P2034") {
        if (attempt < MAX_RETRIES) {
          continue;
        }

        throw createServiceError(
          "Trip could not be created because of concurrent schedule changes. Please try again.",
          409,
        );
      }

      // Handle database foreign key errors.
      if (prismaCode === "P2003") {
        throw createServiceError("Invalid bus reference", 400);
      }

      throw error;
    }
  }

  throw createServiceError("Unable to create bus trip", 500);
}

export async function getAllBusTrips(filters: GetBusTripsQuery) {
  const {
    page,
    limit,
    sourceCity,
    destinationCity,
    status,
    busType,
    busId,
    departureFrom,
    departureTo,
  } = filters;

  // Calculate pagination offset.
  const skip = (page - 1) * limit;

  // Build dynamic Prisma filters.
  const where = {
    ...(sourceCity && {
      sourceCity: {
        contains: sourceCity,
        mode: "insensitive" as const,
      },
    }),

    ...(destinationCity && {
      destinationCity: {
        contains: destinationCity,
        mode: "insensitive" as const,
      },
    }),

    ...(status && {
      status,
    }),

    ...(busId && {
      busId,
    }),

    ...(busType && {
      bus: {
        is: {
          busType,
        },
      },
    }),

    ...(departureFrom || departureTo
      ? {
          departureAt: {
            ...(departureFrom && {
              gte: departureFrom,
            }),

            ...(departureTo && {
              lte: departureTo,
            }),
          },
        }
      : {}),
  };

  // Fetch trips and total count together.
  const [trips, total] = await prisma.$transaction([
    prisma.busTrip.findMany({
      where,

      skip,
      take: limit,

      orderBy: {
        departureAt: "asc",
      },

      include: {
        bus: {
          select: {
            id: true,
            busNumber: true,
            busType: true,
            capacity: true,
            isActive: true,
          },
        },

        _count: {
          select: {
            seats: true,
            bookings: true,
          },
        },
      },
    }),

    prisma.busTrip.count({
      where,
    }),
  ]);

  return {
    trips,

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

export async function getBusTripById(id: string) {
  const trip = await prisma.busTrip.findUnique({
    where: {
      id,
    },

    include: {
      // Physical bus information
      bus: {
        select: {
          id: true,
          busNumber: true,
          busType: true,
          capacity: true,
          isActive: true,
        },
      },

      // Individual seat information
      seats: {
        select: {
          id: true,
          seatNumber: true,
          status: true,
        },
      },

      // Count related records without fetching all of them
      _count: {
        select: {
          seats: true,
          bookings: true,
        },
      },
    },
  });

  if (!trip) {
    return null;
  }

  // Natural numeric sorting: S1, S2, S3 ... S10
  const sortedSeats = [...trip.seats].sort((a, b) => {
    const aNumber = Number(a.seatNumber.replace(/\D/g, ""));
    const bNumber = Number(b.seatNumber.replace(/\D/g, ""));

    return aNumber - bNumber;
  });

  // Calculate seat availability summary.
  const seatSummary = {
    total: sortedSeats.length,
    available: sortedSeats.filter((seat) => seat.status === "AVAILABLE").length,
    held: sortedSeats.filter((seat) => seat.status === "HELD").length,
    booked: sortedSeats.filter((seat) => seat.status === "BOOKED").length,
  };

  return {
    ...trip,
    seats: sortedSeats,
    seatSummary,
  };
}

export async function updateBusTrip(id: string, input: UpdateBusTripInput) {
  try {
    return await prisma.$transaction(
      async (tx) => {
        // 1. Find existing trip.
        const existingTrip = await tx.busTrip.findUnique({
          where: { id },
          include: {
            seats: {
              select: {
                status: true,
              },
            },
          },
        });

        if (!existingTrip) {
          throw createServiceError("Bus trip not found", 404);
        }

        // 2. Only scheduled trips can be updated.
        if (existingTrip.status !== "SCHEDULED") {
          throw createServiceError("Only scheduled trips can be updated", 409);
        }

        // 3. Prevent changes after seats are held or booked.
        const hasReservedSeats = existingTrip.seats.some(
          (seat) => seat.status === "HELD" || seat.status === "BOOKED",
        );

        if (hasReservedSeats) {
          throw createServiceError(
            "Cannot update a trip with held or booked seats",
            409,
          );
        }

        // 4. Calculate effective departure and arrival.
        const departureAt = input.departureAt ?? existingTrip.departureAt;

        const arrivalAt = input.arrivalAt ?? existingTrip.arrivalAt;

        // 5. Validate effective dates.
        if (departureAt <= new Date()) {
          throw createServiceError("Departure must be in the future", 400);
        }

        if (arrivalAt <= departureAt) {
          throw createServiceError("Arrival must be after departure", 400);
        }

        // 6. Check overlapping trips.
        const overlappingTrip = await tx.busTrip.findFirst({
          where: {
            busId: existingTrip.busId,

            id: {
              not: id,
            },

            status: {
              in: ["SCHEDULED", "IN_PROGRESS"],
            },

            departureAt: {
              lt: arrivalAt,
            },

            arrivalAt: {
              gt: departureAt,
            },
          },
          select: {
            id: true,
          },
        });

        if (overlappingTrip) {
          throw createServiceError(
            "This bus already has another trip during the selected time",
            409,
          );
        }

        // 7. Update trip.
        return await tx.busTrip.update({
          where: { id },

          data: {
            ...(input.sourceCity !== undefined && {
              sourceCity: input.sourceCity,
            }),

            ...(input.sourceState !== undefined && {
              sourceState: input.sourceState,
            }),

            ...(input.destinationCity !== undefined && {
              destinationCity: input.destinationCity,
            }),

            ...(input.destinationState !== undefined && {
              destinationState: input.destinationState,
            }),

            ...(input.departureAt !== undefined && {
              departureAt: input.departureAt,
            }),

            ...(input.arrivalAt !== undefined && {
              arrivalAt: input.arrivalAt,
            }),

            ...(input.pricePerSeat !== undefined && {
              pricePerSeat: input.pricePerSeat,
            }),

            ...(input.currency !== undefined && {
              currency: input.currency,
            }),
          },

          include: {
            bus: {
              select: {
                id: true,
                busNumber: true,
                busType: true,
                capacity: true,
              },
            },

            seats: {
              orderBy: {
                seatNumber: "asc",
              },
            },
          },
        });
      },
      {
        isolationLevel: "Serializable",
      },
    );
  } catch (error) {
    const prismaCode = getPrismaErrorCode(error);

    if (prismaCode === "P2034") {
      throw createServiceError(
        "Concurrent trip update detected. Please try again.",
        409,
      );
    }

    if (prismaCode === "P2025") {
      throw createServiceError("Bus trip not found", 404);
    }

    throw error;
  }
}

export async function cancelBusTrip(id: string) {
  try {
    return await prisma.$transaction(
      async (tx) => {
        // 1. Find the trip and its seat statuses.
        const existingTrip = await tx.busTrip.findUnique({
          where: { id },
          include: {
            seats: {
              select: {
                status: true,
              },
            },
          },
        });

        if (!existingTrip) {
          throw createServiceError(
            "Bus trip not found",
            404,
          );
        }

        // 2. Only scheduled trips can be cancelled.
        if (existingTrip.status !== "SCHEDULED") {
          throw createServiceError(
            "Only scheduled trips can be cancelled",
            409,
          );
        }

        // 3. Check for held or booked seats.
        const hasReservedSeats = existingTrip.seats.some(
          (seat) =>
            seat.status === "HELD" ||
            seat.status === "BOOKED",
        );

        if (hasReservedSeats) {
          throw createServiceError(
            "Cannot cancel a trip with held or booked seats. Resolve bookings first.",
            409,
          );
        }

        // 4. Cancel the trip.
        return await tx.busTrip.update({
          where: { id },

          data: {
            status: "CANCELLED",
          },

          include: {
            bus: {
              select: {
                id: true,
                busNumber: true,
                busType: true,
              },
            },

            seats: true,
          },
        });
      },
      {
        isolationLevel: "Serializable",
      },
    );
  } catch (error) {
    const prismaCode = getPrismaErrorCode(error);

    if (prismaCode === "P2034") {
      throw createServiceError(
        "Concurrent trip update detected. Please try again.",
        409,
      );
    }

    if (prismaCode === "P2025") {
      throw createServiceError(
        "Bus trip not found",
        404,
      );
    }

    throw error;
  }
}

