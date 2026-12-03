import { z } from "zod";

export const createBusSchema = z.object({
  busNumber: z
    .string()
    .trim()
    .min(4, "Bus number must be at least 4 characters")
    .max(20, "Bus number cannot exceed 20 characters")
    .transform((value) => value.toUpperCase()),

  busType: z.enum([
    "AC",
    "NON_AC",
    "SLEEPER",
    "SEMI_SLEEPER",
  ]),

  capacity: z
    .number()
    .int("Capacity must be an integer")
    .positive("Capacity must be greater than zero"),

  amenities: z
    .array(
      z.string().trim().min(1).max(50),
    )
    .max(30)
    .default([]),

  driverId: z.string().uuid().nullable().optional(),
});

export type CreateBusInput = z.infer<
  typeof createBusSchema
>;

export const getBusesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),

  limit: z.coerce.number().int().min(1).max(100).default(10),

  busType: z.enum([
    "AC",
    "NON_AC",
    "SLEEPER",
    "SEMI_SLEEPER",
  ]).optional(),

  isActive: z
    .enum(["true", "false"])
    .optional()
    .transform((value) =>
      value === undefined ? undefined : value === "true",
    ),

  search: z.string().trim().max(50).optional(),
});

export type GetBusesQuery = z.infer<
  typeof getBusesQuerySchema
>;