import type { Request, Response, NextFunction } from "express";
import { createBusTripSchema } from "../validators/bus-trip.validator.js";
import { getBusTripsQuerySchema } from "../validators/bus-trip.validator.js";
import { createBusTrip } from "../services/bus-trip.service.js";
import { getAllBusTrips } from "../services/bus-trip.service.js";
import { getBusTripByIdSchema } from "../validators/bus-trip.validator.js";
import { getBusTripById } from "../services/bus-trip.service.js";
import { updateBusTripSchema } from "../validators/bus-trip.validator.js";
import { updateBusTrip } from "../services/bus-trip.service.js";
import { cancelBusTrip } from "../services/bus-trip.service.js";

export async function createBusTripController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    // 1. Validate request body
    const validation = createBusTripSchema.safeParse(req.body);

    if (!validation.success) {
      res.status(400).json({
        success: false,
        message: "Trip validation failed",
        errors: validation.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });

      return;
    }

    // 2. Call service
    const trip = await createBusTrip(validation.data);

    // 3. Return successful response
    res.status(201).json({
      success: true,
      message: "Bus trip created successfully",
      data: trip,
    });
  } catch (error) {
    next(error);
  }
}

export async function getAllBusTripsController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    // 1. Validate query parameters.
    const validation = getBusTripsQuerySchema.safeParse(req.query);

    if (!validation.success) {
      res.status(400).json({
        success: false,
        message: "Invalid query parameters",
        errors: validation.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });

      return;
    }

    // 2. Call service.
    const result = await getAllBusTrips(validation.data);

    // 3. Return response.
    res.status(200).json({
      success: true,
      message: "Bus trips fetched successfully",
      data: result.trips,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
}

export async function getBusTripByIdController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    // 1. Validate trip ID.
    const validation = getBusTripByIdSchema.safeParse({
      id: req.params.id,
    });

    if (!validation.success) {
      res.status(400).json({
        success: false,
        message: "Invalid bus trip ID",
        errors: validation.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });

      return;
    }

    // 2. Fetch trip.
    const trip = await getBusTripById(validation.data.id);

    // 3. Check whether trip exists.
    if (!trip) {
      res.status(404).json({
        success: false,
        message: "Bus trip not found",
      });

      return;
    }

    // 4. Return trip details.
    res.status(200).json({
      success: true,
      message: "Bus trip fetched successfully",
      data: trip,
    });
  } catch (error) {
    next(error);
  }
}

export async function updateBusTripController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    // 1. Validate trip ID.
    const idValidation = getBusTripByIdSchema.safeParse({
      id: req.params.id,
    });

    if (!idValidation.success) {
      res.status(400).json({
        success: false,
        message: "Invalid bus trip ID",
      });

      return;
    }

    // 2. Validate request body.
    const bodyValidation = updateBusTripSchema.safeParse(req.body);

    if (!bodyValidation.success) {
      res.status(400).json({
        success: false,
        message: "Trip update validation failed",
        errors: bodyValidation.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });

      return;
    }

    // 3. Call service.
    const trip = await updateBusTrip(idValidation.data.id, bodyValidation.data);

    // 4. Return response.
    res.status(200).json({
      success: true,
      message: "Bus trip updated successfully",
      data: trip,
    });
  } catch (error) {
    next(error);
  }
}

export async function cancelBusTripController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    // 1. Validate trip ID.
    const idValidation = getBusTripByIdSchema.safeParse({
      id: req.params.id,
    });

    if (!idValidation.success) {
      res.status(400).json({
        success: false,
        message: "Invalid bus trip ID",
      });

      return;
    }

    // 2. Call cancellation service.
    const trip = await cancelBusTrip(
      idValidation.data.id,
    );

    // 3. Return response.
    res.status(200).json({
      success: true,
      message: "Bus trip cancelled successfully",
      data: trip,
    });
  } catch (error) {
    next(error);
  }
}

