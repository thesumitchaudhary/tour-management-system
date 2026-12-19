import { Router } from "express";
import { authenticate } from "../middleware/auth.middleware.js";
import { authorizeRoles } from "../middleware/role.middleware.js";
import { createBusTripController } from "../controller/bus-trip.controller.js";
import { getAllBusTripsController } from "../controller/bus-trip.controller.js";
import { getBusTripByIdController } from "../controller/bus-trip.controller.js";
import { updateBusTripController } from "../controller/bus-trip.controller.js";
import { cancelBusTripController } from "../controller/bus-trip.controller.js";

const router = Router();

router.post(
  "/",
  authenticate,
  authorizeRoles("ADMIN"),
  createBusTripController,
);

router.get(
  "/",
  authenticate,
  authorizeRoles("ADMIN", "TRAVELLER"),
  getAllBusTripsController,
);

router.get(
  "/:id",
  authenticate,
  authorizeRoles("ADMIN", "TRAVELLER"),
  getBusTripByIdController,
);

router.patch(
  "/:id",
  authenticate,
  authorizeRoles("ADMIN"),
  updateBusTripController,
);

router.patch(
  "/:id/cancel",
  authenticate,
  authorizeRoles("ADMIN"),
  cancelBusTripController,
);

export default router;
