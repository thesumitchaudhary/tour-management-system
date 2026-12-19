import { z } from "zod";

export const createBusTripSchema = z
  .object({
    busId: z.string().uuid("Invalid bus ID"),

    sourceCity: z.string().trim().min(2, "Source city is required").max(100),

    sourceState: z.string().trim().min(2, "Source state is required").max(100),

    destinationCity: z
      .string()
      .trim()
      .min(2, "Destination city is required")
      .max(100),

    destinationState: z
      .string()
      .trim()
      .min(2, "Destination state is required")
      .max(100),

    departureAt: z.coerce.date(),

    arrivalAt: z.coerce.date(),

    pricePerSeat: z.coerce
      .number()
      .positive("Price must be greater than zero")
      .finite(),

    currency: z
      .string()
      .trim()
      .length(3, "Currency must have 3 characters")
      .transform((value) => value.toUpperCase())
      .optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    // Departure must be in the future.
    if (data.departureAt <= new Date()) {
      ctx.addIssue({
        code: "custom",
        path: ["departureAt"],
        message: "Departure must be in the future",
      });
    }

    // Arrival must be after departure.
    if (data.arrivalAt <= data.departureAt) {
      ctx.addIssue({
        code: "custom",
        path: ["arrivalAt"],
        message: "Arrival must be after departure",
      });
    }

    // Source and destination should be different.
    if (
      data.sourceCity.toLowerCase() === data.destinationCity.toLowerCase() &&
      data.sourceState.toLowerCase() === data.destinationState.toLowerCase()
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["destinationCity"],
        message: "Source and destination cannot be the same",
      });
    }
  });

export type CreateBusTripInput = z.infer<typeof createBusTripSchema>;

export const getBusTripsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),

    limit: z.coerce.number().int().min(1).max(100).default(10),

    sourceCity: z.string().trim().min(1).max(100).optional(),

    destinationCity: z.string().trim().min(1).max(100).optional(),

    status: z
      .enum(["SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED"])
      .optional(),

    busType: z.enum(["AC", "NON_AC", "SLEEPER", "SEMI_SLEEPER"]).optional(),

    busId: z.string().uuid().optional(),

    departureFrom: z.coerce.date().optional(),

    departureTo: z.coerce.date().optional(),
  })
  .strict()
  .refine(
    (data) =>
      !data.departureFrom ||
      !data.departureTo ||
      data.departureFrom <= data.departureTo,
    {
      message: "departureFrom must be before departureTo",
      path: ["departureTo"],
    },
  );

export type GetBusTripsQuery = z.infer<typeof getBusTripsQuerySchema>;

export const getBusTripByIdSchema = z.object({
  id: z.string().uuid("Invalid bus trip ID"),
});

export type GetBusTripByIdInput = z.infer<typeof getBusTripByIdSchema>;

export const updateBusTripSchema = z
  .object({
    sourceCity: z.string().trim().min(2).max(100).optional(),

    sourceState: z.string().trim().min(2).max(100).optional(),

    destinationCity: z.string().trim().min(2).max(100).optional(),

    destinationState: z.string().trim().min(2).max(100).optional(),

    departureAt: z.coerce.date().optional(),

    arrivalAt: z.coerce.date().optional(),

    pricePerSeat: z.coerce.number().positive().finite().optional(),

    currency: z
      .string()
      .trim()
      .length(3)
      .transform((value) => value.toUpperCase())
      .optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required",
  })
  .refine(
    (data) =>
      !data.departureAt || !data.arrivalAt || data.arrivalAt > data.departureAt,
    {
      message: "Arrival must be after departure",
      path: ["arrivalAt"],
    },
  );

export type UpdateBusTripInput = z.infer<typeof updateBusTripSchema>;
