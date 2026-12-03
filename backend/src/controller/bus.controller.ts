import type { Request, Response, NextFunction } from "express";

import { createBusSchema } from "../validators/bus.validator.js";

import { createBus } from "../services/bus.service.js";

import { getBusesQuerySchema } from "../validators/bus.validator.js";

import { getAllBuses } from "../services/bus.service.js";

import { file } from "zod";

export async function createBusController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    // 1. Validate request body
    const validation = createBusSchema.safeParse(req.body);

    if (!validation.success) {
      res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: validation.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });

      return;
    }

    // 2. Call service
    const bus = await createBus(validation.data);

    // 3. Send response
    res.status(201).json({
      success: true,
      message: "Bus created successfully",
      data: bus,
    });
  } catch (error) {
    next(error);
  }
}

export async function getAllBusesController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    // 1. Validate query parameters
    const validation = getBusesQuerySchema.safeParse(req.query);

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

    // 2. Call service
    const result = await getAllBuses(validation.data);

    // 3. Return response
    res.status(200).json({
      success: true,
      message: "Buses fetched successfully",
      data: result.buses,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
}